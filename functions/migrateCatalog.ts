import { createHash } from 'node:crypto';
import { LEGACY_PLAYLIST_CATALOG, LEGACY_VIDEO_CATALOG, CONTENT_CATEGORIES } from '../src/types/data.ts';
import { createCatalogMigrationPlan, validateCatalogDocument } from './catalogMigrationPlan.js';

const apply = process.argv.includes('--apply');
const projectArg = process.argv.find((argument) => argument.startsWith('--project='));
const projectId = projectArg?.slice('--project='.length)
  || process.env.GCLOUD_PROJECT
  || process.env.GOOGLE_CLOUD_PROJECT
  || process.env.FIREBASE_PROJECT_ID;
const sourceHash = createHash('sha256')
  .update(JSON.stringify([LEGACY_VIDEO_CATALOG, LEGACY_PLAYLIST_CATALOG, CONTENT_CATEGORIES]))
  .digest('hex');
const plan = createCatalogMigrationPlan({
  videos: LEGACY_VIDEO_CATALOG,
  playlists: LEGACY_PLAYLIST_CATALOG,
  categories: CONTENT_CATEGORIES,
});

const validatePlan = () => {
  const validationErrors = [];
  for (const [collection, records] of Object.entries(plan.collections)) {
    for (const record of records) {
      const result = validateCatalogDocument(record, collection);
      if (!result.valid) validationErrors.push({ collection, id: record.id, reason: result.reason });
    }
  }
  return validationErrors;
};

const fatalIssueCodes = new Set([
  'duplicate-id',
  'missing-category',
  'missing-video-reference',
]);

const sourceInventory = () => ({
  videos: plan.collections.videos.map((item) => ({
    id: item.id,
    title: item.title,
    categoryId: item.categoryId,
    subcategoryId: item.subcategoryId || null,
    gameId: item.gameId || null,
    playlistIds: item.playlistIds,
    thumbnailUrl: item.thumbnailUrl,
    playbackUrl: item.playbackUrl || null,
    status: item.status,
  })),
  categories: plan.collections.categories.map((item) => ({
    id: item.id,
    name: item.name,
    legacyCategory: item.legacyCategory || null,
    active: item.active,
    order: item.order,
  })),
  subcategories: plan.collections.subcategories.map((item) => ({
    id: item.id,
    name: item.name,
    categoryId: item.categoryId,
  })),
  games: plan.collections.games.map((item) => ({
    id: item.id,
    name: item.name,
    categoryId: item.categoryId,
  })),
  playlists: plan.collections.playlists.map((item) => ({
    id: item.id,
    title: item.title,
    categoryId: item.categoryId,
    subcategoryId: item.subcategoryId || null,
    gameId: item.gameId || null,
    videoIds: item.videoIds,
    seasonIds: item.seasonIds,
    thumbnailUrl: item.thumbnailUrl,
    status: item.status,
  })),
  seasons: plan.collections.seasons,
  episodes: plan.collections.episodes,
});

const printReport = (mode, extra = {}) => {
  const report = {
    mode,
    projectId: projectId || null,
    sourceHash,
    counts: plan.summary,
    statuses: {
      videos: {
        published: plan.collections.videos.filter((item) => item.status === 'published').length,
        draft: plan.collections.videos.filter((item) => item.status === 'draft').length,
      },
      playlists: {
        published: plan.collections.playlists.filter((item) => item.status === 'published').length,
        draft: plan.collections.playlists.filter((item) => item.status === 'draft').length,
      },
    },
    inventory: sourceInventory(),
    issues: plan.issues,
    ...extra,
  };
  console.log(JSON.stringify(report, null, 2));
};

const ensurePlanIsValid = () => {
  const validationErrors = validatePlan();
  const fatalIssues = plan.issues.filter((issue) => fatalIssueCodes.has(issue.code));
  if (fatalIssues.length) {
    validationErrors.push(...fatalIssues.map((issue) => ({
      collection: issue.collection || 'relationships',
      id: issue.id || issue.recordId || '',
      reason: `${issue.code}: ${issue.videoId || issue.category || ''}`,
    })));
  }
  if (validationErrors.length) {
    printReport('validation-failed', { validationErrors });
    process.exitCode = 1;
    return false;
  }
  return true;
};

const runDryRun = () => {
  if (!ensurePlanIsValid()) return;
  printReport('dry-run', {
    note: 'No Firestore writes were made. Existing Firestore documents were not checked.',
  });
};

const runMigration = async () => {
  if (!ensurePlanIsValid()) return;
  if (!projectId) {
    throw new Error('Provide --project=<project-id> or configure GCLOUD_PROJECT before --apply.');
  }

  const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app');
  const { FieldValue, getFirestore } = await import('firebase-admin/firestore');
  const app = getApps()[0] || initializeApp({ credential: applicationDefault(), projectId });
  const firestore = getFirestore(app);
  const existingMetaRef = firestore.collection('catalogMeta').doc('current');
  const existingMeta = await existingMetaRef.get();
  if (existingMeta.exists
    && (existingMeta.get('status') !== 'ready' || existingMeta.get('sourceHash') !== sourceHash)) {
    throw new Error('catalogMeta/current contains a different or incomplete migration; refusing to overwrite the active catalog.');
  }

  const written = {};
  const skipped = {};
  for (const [collectionName, records] of Object.entries(plan.collections)) {
    written[collectionName] = 0;
    skipped[collectionName] = 0;
    for (let start = 0; start < records.length; start += 300) {
      const slice = records.slice(start, start + 300);
      const references = slice.map((record) => firestore.collection(collectionName).doc(record.id));
      const existing = references.length ? await firestore.getAll(...references) : [];
      const batch = firestore.batch();
      let pending = 0;
      slice.forEach((record, index) => {
        if (existing[index]?.exists) {
          skipped[collectionName] += 1;
          return;
        }
        batch.create(references[index], record);
        pending += 1;
        written[collectionName] += 1;
      });
      if (pending) await batch.commit();
    }
  }

  const verificationErrors = [];
  const storedCollections = new Map();
  for (const [collectionName, records] of Object.entries(plan.collections)) {
    const storedRecords = new Map();
    storedCollections.set(collectionName, storedRecords);
    for (let start = 0; start < records.length; start += 300) {
      const slice = records.slice(start, start + 300);
      const references = slice.map((record) => firestore.collection(collectionName).doc(record.id));
      const snapshots = references.length ? await firestore.getAll(...references) : [];
      snapshots.forEach((snapshot, index) => {
        if (!snapshot.exists) {
          verificationErrors.push({ collection: collectionName, id: slice[index].id, reason: 'Missing after migration.' });
          return;
        }
        const result = validateCatalogDocument({ id: snapshot.id, ...snapshot.data() }, collectionName);
        storedRecords.set(snapshot.id, { id: snapshot.id, ...snapshot.data() });
        if (!result.valid) {
          verificationErrors.push({ collection: collectionName, id: snapshot.id, reason: result.reason });
        }
      });
    }
  }
  const lookup = (collectionName, id) => storedCollections.get(collectionName)?.get(id);
  for (const video of storedCollections.get('videos').values()) {
    const category = lookup('categories', video.categoryId);
    if (!category) verificationErrors.push({ collection: 'videos', id: video.id, reason: 'Missing category reference.' });
    const subcategory = video.subcategoryId ? lookup('subcategories', video.subcategoryId) : null;
    if (video.subcategoryId && (!subcategory || subcategory.categoryId !== video.categoryId)) {
      verificationErrors.push({ collection: 'videos', id: video.id, reason: 'Invalid subcategory relationship.' });
    }
    const game = video.gameId ? lookup('games', video.gameId) : null;
    if (video.gameId && (!game || game.categoryId !== video.categoryId)) {
      verificationErrors.push({ collection: 'videos', id: video.id, reason: 'Invalid game relationship.' });
    }
    for (const playlistId of video.playlistIds || []) {
      if (!lookup('playlists', playlistId)) {
        verificationErrors.push({ collection: 'videos', id: video.id, reason: `Missing playlist reference: ${playlistId}.` });
      }
    }
  }
  for (const playlist of storedCollections.get('playlists').values()) {
    if (!lookup('categories', playlist.categoryId)) {
      verificationErrors.push({ collection: 'playlists', id: playlist.id, reason: 'Missing category reference.' });
    }
    for (const videoId of playlist.videoIds || []) {
      if (!lookup('videos', videoId)) {
        verificationErrors.push({ collection: 'playlists', id: playlist.id, reason: `Missing video reference: ${videoId}.` });
      }
    }
    const episodeVideoIds = [...storedCollections.get('episodes').values()]
      .filter((episode) => episode.playlistId === playlist.id)
      .map((episode) => episode.videoId);
    const referencedVideoIds = [...new Set([...(playlist.videoIds || []), ...episodeVideoIds])];
    if (playlist.status === 'published' && (
      !referencedVideoIds.length
      || !referencedVideoIds.every((videoId) => {
        const video = lookup('videos', videoId);
        return video
          && video.status === 'published'
          && video.playbackValidated === true
          && validateCatalogDocument(video, 'videos').valid;
      })
    )) {
      verificationErrors.push({ collection: 'playlists', id: playlist.id, reason: 'Published playlist has invalid or empty video references.' });
    }
  }
  for (const season of storedCollections.get('seasons').values()) {
    if (!lookup('playlists', season.playlistId)) {
      verificationErrors.push({ collection: 'seasons', id: season.id, reason: 'Missing playlist reference.' });
    }
  }
  for (const episode of storedCollections.get('episodes').values()) {
    const season = lookup('seasons', episode.seasonId);
    const playlist = lookup('playlists', episode.playlistId);
    const video = lookup('videos', episode.videoId);
    if (!season || season.playlistId !== episode.playlistId
      || !playlist || !video || video.status !== 'published' || video.playbackValidated !== true) {
      verificationErrors.push({ collection: 'episodes', id: episode.id, reason: 'Invalid playlist, season, or video relationship.' });
    }
  }
  if (verificationErrors.length) {
    printReport('verification-failed', { written, skipped, verificationErrors });
    throw new Error('Firestore migration validation failed; catalogMeta/current was not created.');
  }

  if (!existingMeta.exists) {
    await existingMetaRef.create({
      status: 'ready',
      schemaVersion: 1,
      sourceHash,
      revision: 1,
      migratedAt: Date.now(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  printReport('applied-and-validated', {
    written,
    skipped,
    metadataCreated: !existingMeta.exists,
    verificationErrors: [],
  });
};

if (apply) {
  runMigration().catch((error) => {
    console.error(`Catalog migration failed: ${error.message}`);
    process.exitCode = 1;
  });
} else {
  runDryRun();
}
