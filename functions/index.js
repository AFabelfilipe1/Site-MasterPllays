import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import {
  extractYouTubeId,
  validateCatalogInput,
  CATALOG_COLLECTIONS,
  hasCatalogAdminAccess,
} from './catalogValidation.js';

initializeApp();

const db = getFirestore();
const auth = getAuth();
const callableOptions = { region: 'us-central1' };
const masterAdminUid = defineString('MASTER_ADMIN_UID');

function requireAdmin(request) {
  if (!hasCatalogAdminAccess(request.auth, masterAdminUid.value())) {
    throw new HttpsError('permission-denied', 'Acesso exclusivo ao administrador principal.');
  }
}

async function countQuery(query) {
  const result = await query.count().get();
  return result.data().count;
}

async function listAllAuthUsers() {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

async function writeInBatches(writes) {
  for (let offset = 0; offset < writes.length; offset += 450) {
    const batch = db.batch();
    writes.slice(offset, offset + 450).forEach((write) => {
      batch.set(write.ref, write.data, { merge: true });
    });
    await batch.commit();
  }
}

function catalogError(message) {
  throw new HttpsError('invalid-argument', message);
}

function assertCatalogReady(meta) {
  if (!meta.exists || meta.get('status') !== 'ready') {
    throw new HttpsError('failed-precondition', 'Execute e valide a migração do catálogo antes de gerenciá-lo.');
  }
}

async function getRequiredReference(transaction, collectionName, id, label) {
  const snapshot = await transaction.get(db.collection(collectionName).doc(id));
  if (!snapshot.exists) {
    throw new HttpsError('failed-precondition', `${label} vinculada não existe.`);
  }
  return snapshot;
}

async function validateCategoryReferences(transaction, item) {
  const category = await getRequiredReference(transaction, 'categories', item.categoryId, 'A categoria');
  if (category.get('active') !== true) {
    throw new HttpsError('failed-precondition', 'A categoria está desativada.');
  }
  if (item.subcategoryId) {
    const subcategory = await getRequiredReference(transaction, 'subcategories', item.subcategoryId, 'A subcategoria');
    if (subcategory.get('active') !== true || subcategory.get('categoryId') !== item.categoryId) {
      throw new HttpsError('failed-precondition', 'A subcategoria está inativa ou vinculada a outra categoria.');
    }
  }
  if (item.gameId) {
    const game = await getRequiredReference(transaction, 'games', item.gameId, 'O jogo');
    if (game.get('active') !== true || game.get('categoryId') !== item.categoryId) {
      throw new HttpsError('failed-precondition', 'O jogo está inativo ou vinculado a outra categoria.');
    }
  }
}

export const listAdminCatalog = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { collection: collectionName, pageToken } = request.data || {};
  if (!CATALOG_COLLECTIONS.has(collectionName)) catalogError('Coleção de catálogo inválida.');
  assertCatalogReady(await db.collection('catalogMeta').doc('current').get());
  let listQuery = db.collection(collectionName).orderBy('order', 'asc').limit(100);
  if (typeof pageToken === 'string' && pageToken) {
    const cursor = await db.collection(collectionName).doc(pageToken).get();
    if (!cursor.exists) throw new HttpsError('invalid-argument', 'Cursor de paginação inválido.');
    listQuery = db.collection(collectionName).orderBy('order', 'asc').startAfter(cursor).limit(100);
  }
  const snapshot = await listQuery.get();
  return {
    items: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
    nextPageToken: snapshot.size === 100 ? snapshot.docs[snapshot.docs.length - 1].id : null,
  };
});

export const saveAdminCatalogItem = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { collection: collectionName, id, data } = request.data || {};
  const inputError = validateCatalogInput(collectionName, id, data);
  if (inputError) catalogError(inputError);
  const itemRef = db.collection(collectionName).doc(id);
  const metaRef = db.collection('catalogMeta').doc('current');
  const now = Date.now();

  await db.runTransaction(async (transaction) => {
    const [meta, existing] = await Promise.all([
      transaction.get(metaRef),
      transaction.get(itemRef),
    ]);
    assertCatalogReady(meta);
    const record = {
      ...(existing.exists ? existing.data() : {}),
      ...data,
    };
    delete record.id;
    delete record.createdAt;
    delete record.updatedAt;
    const candidate = {
      ...record,
      id,
      createdAt: existing.exists ? existing.get('createdAt') : now,
      updatedAt: now,
      order: Number.isInteger(record.order) ? record.order : 0,
    };

    if (collectionName === 'videos') {
      if (!Object.prototype.hasOwnProperty.call(data, 'subcategoryId')) delete candidate.subcategoryId;
      if (!Object.prototype.hasOwnProperty.call(data, 'gameId')) delete candidate.gameId;
      const youtubeId = extractYouTubeId(candidate.playbackUrl);
      if (candidate.status === 'published' && !youtubeId) {
        throw new HttpsError('failed-precondition', 'Não é possível publicar sem uma URL YouTube válida.');
      }
      if (youtubeId) {
        candidate.youtubeId = youtubeId;
        candidate.playbackUrl = `https://www.youtube.com/embed/${youtubeId}`;
        candidate.playbackValidated = true;
      } else {
        delete candidate.youtubeId;
        candidate.playbackUrl = '';
        candidate.playbackValidated = false;
      }
      candidate.playlistIds = [...new Set(candidate.playlistIds || [])];
      candidate.createdBy = existing.exists ? existing.get('createdBy') || request.auth.uid : request.auth.uid;
      await validateCategoryReferences(transaction, candidate);
      const previousPlaylistIds = existing.exists && Array.isArray(existing.get('playlistIds'))
        ? existing.get('playlistIds')
        : [];
      const playlistIds = [...new Set([...previousPlaylistIds, ...candidate.playlistIds])];
      const playlistSnapshots = await Promise.all(playlistIds.map((playlistId) =>
        transaction.get(db.collection('playlists').doc(playlistId))));
      playlistSnapshots.forEach((playlist, index) => {
        if (!playlist.exists) {
          throw new HttpsError('failed-precondition', 'Um vínculo de playlist não existe.');
        }
        const playlistId = playlistIds[index];
        const linked = candidate.playlistIds.includes(playlistId);
        const oldVideoIds = Array.isArray(playlist.get('videoIds')) ? playlist.get('videoIds') : [];
        const videoIds = linked
          ? [...new Set([...oldVideoIds, id])]
          : oldVideoIds.filter((videoId) => videoId !== id);
        const shouldUnpublish = playlist.get('status') === 'published'
          && (!linked || candidate.status !== 'published');
        transaction.update(playlist.ref, {
          videoIds,
          playlistValidated: !shouldUnpublish && playlist.get('playlistValidated') === true,
          ...(shouldUnpublish ? { status: 'unpublished' } : {}),
          updatedAt: now,
        });
      });
    } else if (collectionName === 'categories') {
      candidate.name = candidate.name.trim();
      candidate.slug = candidate.slug.trim();
    } else if (collectionName === 'subcategories' || collectionName === 'games') {
      const category = await getRequiredReference(transaction, 'categories', candidate.categoryId, 'A categoria');
      if (category.get('active') !== true) {
        throw new HttpsError('failed-precondition', 'Não é possível vincular a uma categoria inativa.');
      }
    } else if (collectionName === 'playlists') {
      if (!Object.prototype.hasOwnProperty.call(data, 'subcategoryId')) delete candidate.subcategoryId;
      if (!Object.prototype.hasOwnProperty.call(data, 'gameId')) delete candidate.gameId;
      candidate.videoIds = [...new Set(candidate.videoIds || [])];
      await validateCategoryReferences(transaction, candidate);
      const seasonQuery = db.collection('seasons').where('playlistId', '==', id);
      const seasons = await transaction.get(seasonQuery);
      const episodes = await transaction.get(db.collection('episodes').where('playlistId', '==', id));
      candidate.seasonIds = seasons.docs.map((season) => season.id);
      const referencedVideoIds = [...new Set([
        ...candidate.videoIds,
        ...episodes.docs.map((episode) => episode.get('videoId')).filter(Boolean),
      ])];
      const videoSnapshots = await Promise.all(referencedVideoIds.map((videoId) =>
        transaction.get(db.collection('videos').doc(videoId))));
      const allVideosPlayable = videoSnapshots.length > 0 && videoSnapshots.every((video) =>
        video.exists
        && video.get('status') === 'published'
        && video.get('playbackValidated') === true
        && extractYouTubeId(video.get('playbackUrl')) !== null);
      if (candidate.status === 'published' && !allVideosPlayable) {
        throw new HttpsError('failed-precondition', 'A playlist publicada precisa conter episódios ou vídeos publicados e reproduzíveis.');
      }
      candidate.playlistValidated = candidate.status === 'published' && allVideosPlayable;
      const previousVideoIds = existing.exists && Array.isArray(existing.get('videoIds'))
        ? existing.get('videoIds')
        : [];
      const previousSeasonVideoIds = existing.exists
        ? episodes.docs.map((episode) => episode.get('videoId')).filter(Boolean)
        : [];
      const videoIds = [...new Set([
        ...previousVideoIds,
        ...previousSeasonVideoIds,
        ...referencedVideoIds,
      ])];
      const linkedVideos = await Promise.all(videoIds.map((videoId) =>
        transaction.get(db.collection('videos').doc(videoId))));
      linkedVideos.forEach((video, index) => {
        if (!video.exists) {
          throw new HttpsError('failed-precondition', 'Um vídeo vinculado à playlist não existe.');
        }
        const videoId = videoIds[index];
        const playlistIds = Array.isArray(video.get('playlistIds')) ? video.get('playlistIds') : [];
        const isEpisode = episodes.docs.some((episode) => episode.get('videoId') === videoId);
        const nextPlaylistIds = candidate.videoIds.includes(videoId) || isEpisode
          ? [...new Set([...playlistIds, id])]
          : playlistIds.filter((playlistId) => playlistId !== id);
        transaction.update(video.ref, { playlistIds: nextPlaylistIds, updatedAt: now });
      });
    } else if (collectionName === 'seasons') {
      const parentPlaylistIds = [...new Set([
        candidate.playlistId,
        ...(existing.exists && existing.get('playlistId') !== candidate.playlistId
          ? [existing.get('playlistId')]
          : []),
      ])];
      const parentPlaylists = await Promise.all(parentPlaylistIds.map((playlistId) =>
        getRequiredReference(transaction, 'playlists', playlistId, 'A playlist')));
      if (parentPlaylists.some((playlist) => playlist.get('status') === 'archived')) {
        throw new HttpsError('failed-precondition', 'Não é possível adicionar uma temporada a uma playlist arquivada.');
      }
      const numberCollision = await transaction.get(db.collection('seasons')
        .where('playlistId', '==', candidate.playlistId)
        .where('seasonNumber', '==', candidate.seasonNumber));
      if (numberCollision.docs.some((season) => season.id !== id)) {
        throw new HttpsError('already-exists', 'Este número de temporada já existe nesta playlist.');
      }
      parentPlaylists.forEach((playlist, index) => {
        const playlistId = parentPlaylistIds[index];
        const seasonIds = Array.isArray(playlist.get('seasonIds')) ? playlist.get('seasonIds') : [];
        const nextSeasonIds = playlistId === candidate.playlistId
          ? [...new Set([...seasonIds, id])]
          : seasonIds.filter((seasonId) => seasonId !== id);
        transaction.update(playlist.ref, { seasonIds: nextSeasonIds, updatedAt: now });
      });
    } else if (collectionName === 'episodes') {
      const [, season, video] = await Promise.all([
        getRequiredReference(transaction, 'playlists', candidate.playlistId, 'A playlist'),
        getRequiredReference(transaction, 'seasons', candidate.seasonId, 'A temporada'),
        getRequiredReference(transaction, 'videos', candidate.videoId, 'O vídeo'),
      ]);
      if (season.get('playlistId') !== candidate.playlistId) {
        throw new HttpsError('failed-precondition', 'A temporada não pertence à playlist informada.');
      }
      if (video.get('status') !== 'published'
        || video.get('playbackValidated') !== true
        || !extractYouTubeId(video.get('playbackUrl'))) {
        throw new HttpsError('failed-precondition', 'O episódio precisa usar um vídeo publicado e reproduzível.');
      }
      const duplicateQuery = db.collection('episodes')
        .where('seasonId', '==', candidate.seasonId)
        .where('videoId', '==', candidate.videoId);
      const duplicates = await transaction.get(duplicateQuery);
      if (duplicates.docs.some((episode) => episode.id !== id)) {
        throw new HttpsError('already-exists', 'Este vídeo já está associado à temporada.');
      }
      const numberCollision = await transaction.get(db.collection('episodes')
        .where('seasonId', '==', candidate.seasonId)
        .where('episodeNumber', '==', candidate.episodeNumber));
      if (numberCollision.docs.some((episode) => episode.id !== id)) {
        throw new HttpsError('already-exists', 'Este número de episódio já existe nesta temporada.');
      }
      const videoPlaylistIds = Array.isArray(video.get('playlistIds')) ? video.get('playlistIds') : [];
      transaction.update(video.ref, {
        playlistIds: [...new Set([...videoPlaylistIds, candidate.playlistId])],
        updatedAt: now,
      });
    }

    if (collectionName === 'playlists' && candidate.status === 'published') {
      candidate.publishedAt = existing.exists ? existing.get('publishedAt') || now : now;
    } else if (collectionName === 'videos' && candidate.status === 'published') {
      candidate.publishedAt = existing.exists ? existing.get('publishedAt') || now : now;
    } else if (['playlists', 'videos'].includes(collectionName)) {
      delete candidate.publishedAt;
    }
    transaction.set(itemRef, candidate);
    transaction.update(metaRef, {
      revision: (Number(meta.get('revision')) || 0) + 1,
      updatedAt: now,
    });
  });
  return { saved: true, id };
});

export const deleteAdminCatalogItem = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { collection: collectionName, id } = request.data || {};
  if (!CATALOG_COLLECTIONS.has(collectionName) || typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) {
    catalogError('Coleção ou identificador inválido.');
  }
  const itemRef = db.collection(collectionName).doc(id);
  const metaRef = db.collection('catalogMeta').doc('current');
  const dependents = await db.runTransaction(async (transaction) => {
    const [meta, item] = await Promise.all([transaction.get(metaRef), transaction.get(itemRef)]);
    assertCatalogReady(meta);
    if (!item.exists) throw new HttpsError('not-found', 'Registro não encontrado.');
    let seasonParent = null;
    let episodeRelations = null;
    if (collectionName === 'seasons') {
      seasonParent = await transaction.get(db.collection('playlists').doc(item.get('playlistId')));
    } else if (collectionName === 'episodes') {
      const playlistId = item.get('playlistId');
      const videoId = item.get('videoId');
      const [playlist, video, sameVideoEpisodes, remainingEpisodes] = await Promise.all([
        transaction.get(db.collection('playlists').doc(playlistId)),
        transaction.get(db.collection('videos').doc(videoId)),
        transaction.get(db.collection('episodes')
          .where('playlistId', '==', playlistId)
          .where('videoId', '==', videoId)),
        transaction.get(db.collection('episodes')
          .where('playlistId', '==', playlistId)),
      ]);
      episodeRelations = { playlistId, videoId, playlist, video, sameVideoEpisodes, remainingEpisodes };
    }
    const dependencyQueries = [];
    if (collectionName === 'categories') {
      dependencyQueries.push(
        db.collection('subcategories').where('categoryId', '==', id).limit(1),
        db.collection('games').where('categoryId', '==', id).limit(1),
        db.collection('videos').where('categoryId', '==', id).limit(1),
        db.collection('playlists').where('categoryId', '==', id).limit(1),
      );
    } else if (collectionName === 'subcategories') {
      dependencyQueries.push(
        db.collection('videos').where('subcategoryId', '==', id).limit(1),
        db.collection('playlists').where('subcategoryId', '==', id).limit(1),
      );
    } else if (collectionName === 'games') {
      dependencyQueries.push(
        db.collection('videos').where('gameId', '==', id).limit(1),
        db.collection('playlists').where('gameId', '==', id).limit(1),
      );
    } else if (collectionName === 'playlists') {
      dependencyQueries.push(
        db.collection('seasons').where('playlistId', '==', id).limit(1),
        db.collection('episodes').where('playlistId', '==', id).limit(1),
        db.collection('videos').where('playlistIds', 'array-contains', id).limit(1),
      );
    } else if (collectionName === 'seasons') {
      dependencyQueries.push(db.collection('episodes').where('seasonId', '==', id).limit(1));
    } else if (collectionName === 'videos') {
      dependencyQueries.push(
        db.collection('episodes').where('videoId', '==', id).limit(1),
        db.collection('playlists').where('videoIds', 'array-contains', id).limit(1),
        db.collectionGroup('favorites').where('videoId', '==', id).limit(1),
        db.collectionGroup('history').where('videoId', '==', id).limit(1),
        db.collectionGroup('collections').where('videoIds', 'array-contains', id).limit(1),
        itemRef.collection('comments').limit(1),
      );
    }
    const dependencies = await Promise.all(dependencyQueries.map((dependencyQuery) => transaction.get(dependencyQuery)));
    const found = dependencies.flatMap((snapshot) => snapshot.docs.map((document) => document.ref.path));
    if (found.length) return found;
    if (collectionName === 'seasons' && seasonParent?.exists) {
      const seasonIds = Array.isArray(seasonParent.get('seasonIds')) ? seasonParent.get('seasonIds') : [];
      transaction.update(seasonParent.ref, {
        seasonIds: seasonIds.filter((seasonId) => seasonId !== id),
        updatedAt: Date.now(),
      });
    }
    if (collectionName === 'episodes' && episodeRelations?.playlist.exists && episodeRelations.video.exists) {
      const {
        playlistId,
        videoId,
        playlist,
        video,
        sameVideoEpisodes,
        remainingEpisodes,
      } = episodeRelations;
      const otherSameVideoEpisodes = sameVideoEpisodes.docs.filter((episode) => episode.id !== id);
      const playlistVideoIds = Array.isArray(playlist.get('videoIds')) ? playlist.get('videoIds') : [];
      if (!otherSameVideoEpisodes.length && !playlistVideoIds.includes(videoId)) {
        const playlistIds = Array.isArray(video.get('playlistIds')) ? video.get('playlistIds') : [];
        transaction.update(video.ref, {
          playlistIds: playlistIds.filter((existingPlaylistId) => existingPlaylistId !== playlistId),
          updatedAt: Date.now(),
        });
      }
      const remainingEpisodeCount = remainingEpisodes.docs.filter((episode) => episode.id !== id).length;
      if (!remainingEpisodeCount && !playlistVideoIds.length && playlist.get('status') === 'published') {
        transaction.update(playlist.ref, {
          status: 'unpublished',
          playlistValidated: false,
          updatedAt: Date.now(),
        });
      }
    }
    transaction.delete(itemRef);
    transaction.update(metaRef, {
      revision: (Number(meta.get('revision')) || 0) + 1,
      updatedAt: Date.now(),
    });
    return [];
  });
  if (dependents.length) {
    throw new HttpsError('failed-precondition', `Exclusão bloqueada por dependências (${dependents.length}). Desative ou remova os vínculos primeiro.`);
  }
  return { deleted: true };
});

export const getAdminSummary = onCall(
  { ...callableOptions, timeoutSeconds: 120 },
  async (request) => {
    requireAdmin(request);
    const authUsersPromise = listAllAuthUsers();
    const [
      authUsers,
      profileCount,
      videoCount,
      playlistCount,
      clipCount,
      storyCount,
      pendingReportCount,
      authorizationCount,
      pendingAuthorizationCount,
      twitchChannelCount,
      notificationCount,
    ] = await Promise.all([
      authUsersPromise,
      countQuery(db.collectionGroup('profiles')),
      countQuery(db.collection('videos').where('status', '==', 'published')),
      countQuery(db.collection('playlists').where('status', '==', 'published')),
      countQuery(db.collection('shortContent').where('kind', '==', 'clip').where('status', '==', 'published')),
      countQuery(db.collection('shortContent').where('kind', '==', 'story').where('status', '==', 'published')),
      countQuery(db.collection('reports').where('status', '==', 'pending')),
      countQuery(db.collection('liveAuthorizations')),
      countQuery(db.collection('liveAuthorizations').where('status', '==', 'pending')),
      countQuery(db.collection('twitchChannels')),
      countQuery(db.collectionGroup('notifications')),
    ]);

    return {
      metrics: {
        users: { value: authUsers.length, available: true },
        profiles: { value: profileCount, available: true },
        videos: { value: videoCount, available: true },
        playlists: { value: playlistCount, available: true },
        clips: { value: clipCount, available: true },
        stories: { value: storyCount, available: true },
        twitchChannels: { value: twitchChannelCount, available: true },
        liveNow: { value: null, available: false, reason: 'Integração segura com a API oficial da Twitch ainda não configurada.' },
        pendingReports: { value: pendingReportCount, available: true },
        liveAuthorizations: { value: authorizationCount, available: true },
        pendingLiveAuthorizations: { value: pendingAuthorizationCount, available: true },
        notifications: { value: notificationCount, available: true },
      },
    };
  },
);

export const listAdminUsers = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const pageToken = request.data && typeof request.data.pageToken === 'string'
    ? request.data.pageToken
    : undefined;
  const page = await auth.listUsers(50, pageToken);
  const users = await Promise.all(page.users.map(async (user) => {
    const profiles = await db.collection('users').doc(user.uid).collection('profiles').get();
    return {
      uid: user.uid,
      email: user.email || null,
      displayName: user.displayName || null,
      createdAt: user.metadata.creationTime || null,
      disabled: user.disabled,
      admin: user.customClaims && user.customClaims.admin === true,
      liveManager: user.customClaims && user.customClaims.liveManager === true,
      profileCount: profiles.size,
      profiles: profiles.docs.map((profile) => ({
        id: profile.id,
        name: profile.get('name') || null,
        ageClassification: profile.get('ageClassification') || null,
      })),
    };
  }));
  return { users, nextPageToken: page.pageToken || null };
});

export const listAdminReports = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const status = request.data && request.data.status;
  let reportsQuery = db.collection('reports').orderBy('createdAt', 'desc').limit(100);
  if (['pending', 'accepted', 'rejected'].includes(status)) {
    reportsQuery = db.collection('reports').where('status', '==', status)
      .orderBy('createdAt', 'desc').limit(100);
  }
  const snapshot = await reportsQuery.get();
  return {
    reports: snapshot.docs.map((item) => ({
      id: item.id,
      targetType: item.get('targetType') || 'unknown',
      targetId: item.get('targetId') || null,
      reason: item.get('reason') || '',
      status: item.get('status') || 'pending',
      createdAt: item.get('createdAt') || null,
      adminNote: item.get('adminNote') || '',
    })),
  };
});

export const listAdminShortContent = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const kind = request.data && request.data.kind;
  if (!['clip', 'story'].includes(kind)) {
    throw new HttpsError('invalid-argument', 'Tipo de conteúdo inválido.');
  }
  const snapshot = await db.collection('shortContent').where('kind', '==', kind)
    .orderBy('publishedAt', 'desc').limit(100).get();
  return {
    items: snapshot.docs.map((item) => ({
      id: item.id,
      kind: item.get('kind'),
      title: item.get('title') || '',
      creatorId: item.get('creatorId') || '',
      creatorName: item.get('creatorName') || '',
      status: item.get('status') || 'unknown',
      publishedAt: item.get('publishedAt') || null,
      durationSeconds: item.get('durationSeconds') || null,
    })),
  };
});

export const setAdminShortContentStatus = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { contentId, status } = request.data || {};
  if (typeof contentId !== 'string' || !['published', 'unpublished'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Informe um conteúdo e estado válidos.');
  }
  const contentRef = db.collection('shortContent').doc(contentId);
  const snapshot = await contentRef.get();
  if (!snapshot.exists) throw new HttpsError('not-found', 'Conteúdo não encontrado.');
  if (!['published', 'unpublished'].includes(snapshot.get('status'))) {
    throw new HttpsError('failed-precondition', 'Conteúdo pendente exige validação de mídia pelo backend antes de ser publicado.');
  }
  await contentRef.update({ status, updatedAt: Date.now() });
  return { updated: true };
});

export const listAdminComments = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const snapshot = await db.collectionGroup('comments')
    .orderBy('createdAt', 'desc').limit(100).get();
  return {
    comments: snapshot.docs.map((item) => ({
      id: item.id,
      path: item.ref.path,
      contentId: item.get('contentId') || item.get('videoId') || null,
      authorName: item.get('authorName') || item.get('username') || 'Usuário',
      text: item.get('text') || '',
      status: item.get('status') || 'unknown',
      parentId: item.get('parentId') || null,
      createdAt: item.get('createdAt') || null,
    })),
  };
});

export const moderateAdminComment = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { path, status } = request.data || {};
  if (typeof path !== 'string' || !['visible', 'hidden'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Informe comentário e estado válidos.');
  }
  const segments = path.split('/');
  const validVideoComment = segments.length === 4
    && segments[0] === 'videos' && segments[2] === 'comments';
  const validShortComment = segments.length === 4
    && segments[0] === 'shortContent' && segments[2] === 'comments';
  if (!validVideoComment && !validShortComment) {
    throw new HttpsError('invalid-argument', 'Caminho de comentário inválido.');
  }
  const commentRef = db.doc(path);
  if (!(await commentRef.get()).exists) throw new HttpsError('not-found', 'Comentário não encontrado.');
  await commentRef.update({ status, updatedAt: Date.now() });
  return { updated: true };
});

export const resolveAdminReport = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { reportId, status, adminNote = '' } = request.data || {};
  if (typeof reportId !== 'string' || !reportId
    || !['accepted', 'rejected'].includes(status)
    || typeof adminNote !== 'string' || adminNote.length > 1000) {
    throw new HttpsError('invalid-argument', 'Informe denúncia, resultado e observação válidos.');
  }

  const reportRef = db.collection('reports').doc(reportId);
  const reportSnapshot = await reportRef.get();
  if (!reportSnapshot.exists) {
    throw new HttpsError('not-found', 'Denúncia não encontrada.');
  }
  if (reportSnapshot.get('status') !== 'pending') {
    throw new HttpsError('failed-precondition', 'Esta denúncia já foi analisada.');
  }

  const reporterId = reportSnapshot.get('reporterId');
  const profilesSnapshot = typeof reporterId === 'string'
    ? await db.collection('users').doc(reporterId).collection('profiles').get()
    : { docs: [] };
  const writes = [];
  for (const profile of profilesSnapshot.docs) {
    const prefs = await profile.ref.collection('notificationPreferences').doc('settings').get();
    if (prefs.exists && prefs.get('reportResults') === false) continue;
    const notificationId = `report-result-${reportId}`;
    writes.push({
      ref: profile.ref.collection('notifications').doc(notificationId),
      data: {
        id: notificationId,
        kind: 'report',
        title: 'Resultado da denúncia',
        message: status === 'accepted'
          ? 'Sua denúncia foi analisada e aceita.'
          : 'Sua denúncia foi analisada e rejeitada.',
        createdAt: Date.now(),
        read: false,
      },
    });
  }

  if (writes.length > 450) {
    throw new HttpsError('resource-exhausted', 'Não foi possível notificar os perfis: limite de perfis excedido.');
  }
  await db.runTransaction(async (transaction) => {
    const current = await transaction.get(reportRef);
    if (!current.exists || current.get('status') !== 'pending') {
      throw new HttpsError('failed-precondition', 'Esta denúncia já foi analisada.');
    }
    transaction.update(reportRef, {
      status,
      adminNote: adminNote.trim(),
      resolvedAt: Date.now(),
    });
    writes.forEach((write) => transaction.set(write.ref, write.data, { merge: true }));
  });
  return { resolved: true, reporterNotifiedProfiles: writes.length };
});

export const listLiveAuthorizations = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const snapshot = await db.collection('liveAuthorizations').orderBy('requestedAt', 'desc').limit(100).get();
  return {
    authorizations: snapshot.docs.map((item) => ({
      id: item.id,
      userId: item.get('userId'),
      status: item.get('status'),
      requestedAt: item.get('requestedAt'),
      reviewedAt: item.get('reviewedAt') || null,
      channelId: item.get('channelId') || null,
    })),
  };
});

export const reviewLiveAuthorization = onCall(callableOptions, async (request) => {
  requireAdmin(request);
  const { userId, status, channelId } = request.data || {};
  if (typeof userId !== 'string' || !['approved', 'rejected', 'revoked'].includes(status)
    || (status === 'approved' && (typeof channelId !== 'string' || !channelId.trim()))) {
    throw new HttpsError('invalid-argument', 'Informe uma solicitação e uma decisão válidas.');
  }
  const authorizationRef = db.collection('liveAuthorizations').doc(userId);
  const authUser = await auth.getUser(userId);
  const currentClaims = { ...(authUser.customClaims || {}) };
  const wasLiveManager = currentClaims.liveManager === true;

  await db.runTransaction(async (transaction) => {
    const authorization = await transaction.get(authorizationRef);
    if (!authorization.exists) throw new HttpsError('not-found', 'Solicitação não encontrada.');
    const approvedChannel = channelId && channelId.trim();
    if (status === 'approved') {
      if (authorization.get('status') === 'approved'
        && authorization.get('channelId') !== approvedChannel) {
        throw new HttpsError('failed-precondition', 'Revogue a autorização atual antes de associar outro canal.');
      }
      const duplicate = await transaction.get(db.collection('liveAuthorizations')
        .where('status', '==', 'approved')
        .where('channelId', '==', approvedChannel)
        .limit(1));
      if (!duplicate.empty && duplicate.docs[0].id !== userId) {
        throw new HttpsError('already-exists', 'Este canal já está associado a outra conta.');
      }
    }
    transaction.update(authorizationRef, {
      status,
      ...(status === 'approved' ? { channelId: approvedChannel } : {}),
      reviewedAt: Date.now(),
    });
  });

  if (status === 'approved') currentClaims.liveManager = true;
  else delete currentClaims.liveManager;
  await auth.setCustomUserClaims(userId, currentClaims);
  if (status !== 'approved' && wasLiveManager) await auth.revokeRefreshTokens(userId);
  return { updated: true };
});

export const publishAdminAnnouncement = onCall(
  { ...callableOptions, timeoutSeconds: 120 },
  async (request) => {
    requireAdmin(request);
    const { title, message, audience, userIds = [] } = request.data || {};
    if (typeof title !== 'string' || !title.trim() || title.length > 120
      || typeof message !== 'string' || !message.trim() || message.length > 2000
      || !['all', 'selected'].includes(audience)
      || !Array.isArray(userIds) || userIds.length > 200
      || (audience === 'selected' && (userIds.length === 0 || userIds.some((id) => typeof id !== 'string')))) {
      throw new HttpsError('invalid-argument', 'Informe título, mensagem e público válidos.');
    }

    const selectedUserIds = [...new Set(userIds)];
    const recipients = audience === 'all'
      ? await listAllAuthUsers()
      : await Promise.all(selectedUserIds.map((uid) => auth.getUser(uid)));
    const announcementRef = db.collection('adminAnnouncements').doc();
    const createdAt = Date.now();
    await announcementRef.set({
      id: announcementRef.id,
      title: title.trim(),
      message: message.trim(),
      audience,
      createdAt,
      status: 'dispatching',
      createdBy: request.auth.uid,
      recipientCount: 0,
    });

    const writes = [];
    for (const recipient of recipients) {
      const profiles = await db.collection('users').doc(recipient.uid).collection('profiles').get();
      for (const profile of profiles.docs) {
        const prefs = await profile.ref.collection('notificationPreferences').doc('settings').get();
        if (prefs.exists && prefs.get('announcements') === false) continue;
        const notificationId = `announcement-${announcementRef.id}`;
        writes.push({
          ref: profile.ref.collection('notifications').doc(notificationId),
          data: {
            id: notificationId,
            kind: 'announcement',
            title: title.trim(),
            message: message.trim(),
            createdAt,
            read: false,
          },
        });
      }
    }
    await writeInBatches(writes);
    await announcementRef.update({
      status: 'published',
      publishedAt: Date.now(),
      recipientCount: writes.length,
    });
    return { published: true, recipientCount: writes.length, announcementId: announcementRef.id };
  },
);

export const notifyNewShortContent = onDocumentWritten(
  { document: 'shortContent/{contentId}', region: 'us-central1' },
  async (event) => {
    const before = event.data && event.data.before.exists
      ? event.data.before.data()
      : null;
    const after = event.data && event.data.after.exists
      ? event.data.after.data()
      : null;
    if (!after || after.status !== 'published' || (before && before.status === 'published')) {
      return;
    }
    const kind = after.kind;
    if (!['clip', 'story'].includes(kind)) return;

    const profiles = await db.collectionGroup('profiles').get();
    const writes = [];
    for (const profile of profiles.docs) {
      const prefs = await profile.ref.collection('notificationPreferences').doc('settings').get();
      const preferenceKey = kind === 'clip' ? 'clips' : 'stories';
      if (prefs.exists && prefs.get(preferenceKey) === false) continue;
      const notificationId = `published-${kind}-${event.params.contentId}`;
      writes.push({
        ref: profile.ref.collection('notifications').doc(notificationId),
        data: {
          id: notificationId,
          kind,
          title: kind === 'clip' ? 'Novo Clipe' : 'Novo Story',
          message: after.title || 'Um novo conteúdo foi publicado.',
          createdAt: Date.now(),
          read: false,
          href: kind === 'clip' ? '/clipes' : '/stories',
        },
      });
    }
    for (let offset = 0; offset < writes.length; offset += 25) {
      await Promise.all(writes.slice(offset, offset + 25).map((write) =>
        db.runTransaction(async (transaction) => {
          const current = await transaction.get(write.ref);
          if (!current.exists) transaction.create(write.ref, write.data);
        }),
      ));
    }
  },
);
