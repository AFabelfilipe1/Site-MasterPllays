import {
  collection,
  doc,
  documentId,
  enableNetwork,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ContentCategory, Playlist, Season, Video } from '../types';
import type { CatalogCategory, CatalogGame } from '../types/catalog';
import { db } from '../firebase';

const PAGE_SIZE = 100;
const CATALOG_REQUEST_TIMEOUT_MS = 15_000;
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export type CatalogSource = 'firestore' | 'legacy';
export type CatalogErrorKind = 'configuration' | 'permission' | 'connection' | 'timeout' | 'query';

export class CatalogLoadError extends Error {
  constructor(
    readonly kind: CatalogErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'CatalogLoadError';
  }
}

export interface CatalogSnapshot {
  source: CatalogSource;
  videos: Video[];
  playlists: Playlist[];
  categories: ContentCategory[];
  games: CatalogGame[];
  hasMoreVideos: boolean;
  videoCursor: QueryDocumentSnapshot<DocumentData> | null;
  categoryRecords: CatalogCategory[];
  subcategoryNames: Map<string, string>;
}

export type CatalogLoadResult = CatalogSnapshot;

function timestampToNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'toMillis' in value
    && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return 0;
}

function isValidPublishedVideo(data: DocumentData): boolean {
  return data.status === 'published'
    && data.playbackValidated === true
    && typeof data.youtubeId === 'string'
    && YOUTUBE_ID_PATTERN.test(data.youtubeId)
    && data.playbackUrl === `https://www.youtube.com/embed/${data.youtubeId}`
    && typeof data.title === 'string'
    && Boolean(data.title.trim());
}

function buildCategoryIndex(categories: CatalogCategory[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const byLegacyName = new Map<string, CatalogCategory>();
  categories.forEach((category) => {
    byLegacyName.set(category.name, category);
    if (category.legacyCategory) byLegacyName.set(category.legacyCategory, category);
  });
  return { byId, byLegacyName };
}

function normalizeVideo(
  id: string,
  data: DocumentData,
  categories: ReturnType<typeof buildCategoryIndex>,
  subcategories: Map<string, string>,
  episodeInfo?: { seasonId: string; seasonNumber: number; episodeNumber: number },
): Video | null {
  if (!isValidPublishedVideo(data)) return null;
  const category = categories.byId.get(data.categoryId);
  if (!category) return null;
  const thumbnail = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : '';
  const subcategoryName = typeof data.subcategoryId === 'string'
    ? subcategories.get(data.subcategoryId)
    : typeof data.gameId === 'string'
      ? subcategories.get(data.gameId)
      : undefined;
  return {
    id,
    youtubeId: data.youtubeId,
    title: data.title,
    ...(Array.isArray(data.playlistIds)
      ? { playlistIds: data.playlistIds.filter((id: unknown): id is string => typeof id === 'string') }
      : {}),
    thumbnail,
    category: category.legacyCategory || category.name,
    ...(subcategoryName ? { subcategory: subcategoryName } : {}),
    ...(episodeInfo || {}),
    duration: typeof data.duration === 'string' ? data.duration : '',
    ...(typeof data.views === 'string' ? { views: data.views } : {}),
    ...(typeof data.uploadDate === 'string' ? { uploadDate: data.uploadDate } : {}),
    ...(typeof data.isNew === 'boolean' ? { isNew: data.isNew } : {}),
    ...(typeof data.isFeatured === 'boolean' ? { isFeatured: data.isFeatured } : {}),
    description: typeof data.description === 'string' ? data.description : '',
    ...(typeof data.creator === 'string' ? { creator: data.creator } : {}),
    ...(Array.isArray(data.tags) ? { tags: data.tags.filter((tag: unknown): tag is string => typeof tag === 'string') } : {}),
  };
}

export async function withCatalogTimeout<T>(
  request: Promise<T>,
  timeoutMs = CATALOG_REQUEST_TIMEOUT_MS,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutRequest = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new CatalogLoadError(
        'timeout',
        'A consulta ao catálogo excedeu 15 segundos.',
      ));
    }, timeoutMs);
  });
  return Promise.race([request, timeoutRequest]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
}

export function classifyCatalogError(error: unknown): CatalogLoadError {
  if (error instanceof CatalogLoadError) return error;
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : '';
  const message = error instanceof Error ? error.message : '';
  if (code === 'permission-denied' || code === 'unauthenticated' || code === 'firestore/permission-denied') {
    return new CatalogLoadError(
      'permission',
      'O Firebase recusou a leitura do catálogo. Verifique as regras e o acesso público configurados.',
    );
  }
  if (
    code === 'unavailable'
    || code === 'deadline-exceeded'
    || code === 'network-request-failed'
    || /\b(?:offline|network|connection|internet)\b/i.test(message)
  ) {
    return new CatalogLoadError(
      'connection',
      'Não foi possível conectar ao Firebase. Verifique sua conexão e tente novamente.',
    );
  }
  if (code === 'failed-precondition' || code === 'invalid-argument' || code === 'not-found') {
    return new CatalogLoadError(
      'query',
      'A consulta ao catálogo falhou. Verifique a coleção, os campos e os índices configurados.',
    );
  }
  return new CatalogLoadError(
    'query',
    'Não foi possível consultar o catálogo. Tente novamente e verifique a configuração do Firestore.',
  );
}

export async function fetchNextPublishedVideos(
  categories: CatalogCategory[],
  subcategories: Map<string, string>,
  cursor: QueryDocumentSnapshot<DocumentData> | null,
): Promise<{ videos: Video[]; cursor: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }> {
  if (!db) throw new Error('Firestore não está configurado.');
  const baseConstraints = [
    where('status', '==', 'published'),
    where('playbackValidated', '==', true),
    orderBy('order', 'asc'),
  ];
  const pagedQuery = cursor
    ? query(collection(db, 'videos'), ...baseConstraints, startAfter(cursor), limit(PAGE_SIZE))
    : query(collection(db, 'videos'), ...baseConstraints, limit(PAGE_SIZE));
  const snapshot = await getDocs(pagedQuery);
  const categoryIndex = buildCategoryIndex(categories);
  const videos = snapshot.docs
    .map((item) => normalizeVideo(item.id, item.data(), categoryIndex, subcategories))
    .filter((video): video is Video => Boolean(video));
  return {
    videos,
    cursor: snapshot.docs[snapshot.docs.length - 1] || cursor,
    hasMore: snapshot.size === PAGE_SIZE,
  };
}

export async function loadFirestoreCatalog(): Promise<CatalogLoadResult> {
  if (!db) {
    throw new CatalogLoadError(
      'configuration',
      'Firebase não está configurado para este build; o catálogo publicado não pode ser consultado.',
    );
  }
  try {
    return await withCatalogTimeout((async () => {
      await enableNetwork(db);
      return loadCatalogSnapshot(db);
    })());
  } catch (error) {
    throw classifyCatalogError(error);
  }
}

async function loadCatalogSnapshot(firestore: Firestore): Promise<CatalogLoadResult> {
  const meta = await getDoc(doc(firestore, 'catalogMeta', 'current'));
  if (!meta.exists() || meta.get('status') !== 'ready') {
    throw new CatalogLoadError(
      'query',
      'O catálogo Firestore ainda não está ativo. A migração precisa ser concluída e validada antes da publicação.',
    );
  }

  const [categorySnapshot, subcategorySnapshot, gameSnapshot, playlistSnapshot] = await Promise.all([
    getDocs(query(collection(firestore, 'categories'), where('active', '==', true), orderBy('order', 'asc'), limit(PAGE_SIZE))),
    getDocs(query(collection(firestore, 'subcategories'), where('active', '==', true), orderBy('order', 'asc'), limit(PAGE_SIZE))),
    getDocs(query(collection(firestore, 'games'), where('active', '==', true), orderBy('order', 'asc'), limit(PAGE_SIZE))),
    getDocs(query(collection(firestore, 'playlists'), where('status', '==', 'published'), where('playlistValidated', '==', true), orderBy('order', 'asc'), limit(PAGE_SIZE))),
  ]);
  const categories: CatalogCategory[] = categorySnapshot.docs.map((item) => ({
    id: item.id,
    name: item.get('name') || '',
    description: item.get('description') || '',
    slug: item.get('slug') || '',
    ...(item.get('thumbnailUrl') ? { thumbnailUrl: item.get('thumbnailUrl') } : {}),
    ...(item.get('legacyCategory') ? { legacyCategory: item.get('legacyCategory') } : {}),
    active: item.get('active') === true,
    order: item.get('order') || 0,
    createdAt: timestampToNumber(item.get('createdAt')),
    updatedAt: timestampToNumber(item.get('updatedAt')),
  }));
  const subcategoryNames = new Map(
    subcategorySnapshot.docs.map((item) => [item.id, item.get('name') as string]),
  );
  const games: CatalogGame[] = gameSnapshot.docs.map((item) => ({
    id: item.id,
    name: item.get('name') || '',
    slug: item.get('slug') || '',
    categoryId: item.get('categoryId') || '',
    description: item.get('description') || '',
    ...(item.get('thumbnailUrl') ? { thumbnailUrl: item.get('thumbnailUrl') } : {}),
    active: item.get('active') === true,
    order: item.get('order') || 0,
    createdAt: timestampToNumber(item.get('createdAt')),
    updatedAt: timestampToNumber(item.get('updatedAt')),
  }));
  games.forEach((game) => subcategoryNames.set(game.id, game.name));
  const publicCategories: ContentCategory[] = categories.map((category) => ({
    id: category.id,
    label: category.name,
    ...(category.legacyCategory ? { legacyCategory: category.legacyCategory } : {}),
    subcategories: [...new Set([
      ...subcategorySnapshot.docs
        .filter((subcategory) => subcategory.get('categoryId') === category.id)
        .map((subcategory) => subcategory.get('name') as string),
      ...games.filter((game) => game.categoryId === category.id).map((game) => game.name),
    ])],
  }));
  const categoryIndex = buildCategoryIndex(categories);
  const videoPage = await fetchNextPublishedVideos(categories, subcategoryNames, null);
  const rawPlaylists = playlistSnapshot.docs.map((item) => ({ id: item.id, data: item.data() }));
  const playlistDetails = await Promise.all(rawPlaylists.map(async ({ id, data }) => {
    const [seasonsSnapshot, episodesSnapshot] = await Promise.all([
      getDocs(query(collection(firestore, 'seasons'), where('playlistId', '==', id), orderBy('order', 'asc'), limit(PAGE_SIZE))),
      getDocs(query(collection(firestore, 'episodes'), where('playlistId', '==', id), orderBy('order', 'asc'), limit(PAGE_SIZE))),
    ]);
    const seasonDocs = seasonsSnapshot.docs.map((item) => ({
      id: item.id,
      title: item.get('title') || '',
      order: item.get('order') || 0,
      episodeIds: episodesSnapshot.docs
        .filter((episode) => episode.get('seasonId') === item.id)
        .map((episode) => episode.get('videoId') as string),
    }));
    return { id, data, seasons: seasonDocs, episodes: episodesSnapshot.docs, seasonSnapshots: seasonsSnapshot.docs };
  }));
  const episodeByVideo = new Map<string, { seasonId: string; seasonNumber: number; episodeNumber: number }>();
  for (const details of playlistDetails) {
    for (const episode of details.episodes) {
      const season = details.seasonSnapshots.find((item) => item.id === episode.get('seasonId'));
      episodeByVideo.set(episode.get('videoId') as string, {
        seasonId: episode.get('seasonId') as string,
        seasonNumber: season ? Number(season.get('seasonNumber')) || 1 : 1,
        episodeNumber: Number(episode.get('episodeNumber')) || 1,
      });
    }
  }
  const videos = videoPage.videos.map((video) => {
    const episode = episodeByVideo.get(video.id);
    return episode ? { ...video, ...episode } : video;
  });
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const playlists: Playlist[] = playlistDetails.flatMap(({ id, data, seasons }) => {
    const category = categoryIndex.byId.get(data.categoryId);
    if (!category) return [];
    const normalizedSeasons: Season[] = seasons.map((season) => ({
      ...season,
      episodeIds: season.episodeIds.filter((videoId) => videoById.has(videoId)),
    }));
    const videoIds = Array.isArray(data.videoIds)
      ? data.videoIds.filter((videoId: unknown): videoId is string => typeof videoId === 'string')
      : [];
    return [{
      id,
      name: data.title || '',
      category: category.legacyCategory || category.name,
      ...(subcategoryNames.has(data.subcategoryId || data.gameId)
        ? { subcategory: subcategoryNames.get(data.subcategoryId || data.gameId) }
        : {}),
      description: data.description || '',
      thumbnail: data.thumbnailUrl || '',
      videoCount: videoIds.length || normalizedSeasons.reduce((total, season) => total + season.episodeIds.length, 0),
      videoIds,
      ...(normalizedSeasons.length ? { seasons: normalizedSeasons } : {}),
      ...(typeof data.creator === 'string' ? { creator: data.creator } : {}),
      ...(typeof data.isNew === 'boolean' ? { isNew: data.isNew } : {}),
    }];
  });
  return {
    source: 'firestore',
    videos,
    playlists,
    categories: publicCategories,
    games,
    hasMoreVideos: videoPage.hasMore,
    videoCursor: videoPage.cursor,
    categoryRecords: categories,
    subcategoryNames,
  };
}

export function subscribeToCatalogMeta(
  onChange: () => void,
  onError: (error: Error) => void,
): Unsubscribe | null {
  if (!db) return null;
  return onSnapshot(doc(db, 'catalogMeta', 'current'), onChange, onError);
}

export async function getPublishedVideoById(
  videoId: string,
  categories: CatalogCategory[],
  subcategories: Map<string, string>,
): Promise<Video | null> {
  if (!db) {
    throw new CatalogLoadError('configuration', 'Firebase não está configurado para este build.');
  }
  const firestore = db;
  const meta = await getDoc(doc(firestore, 'catalogMeta', 'current'));
  if (!meta.exists() || meta.get('status') !== 'ready') {
    throw new CatalogLoadError('query', 'O catálogo Firestore ainda não está ativo.');
  }
  const snapshot = await getDoc(doc(firestore, 'videos', videoId));
  if (!snapshot.exists()) return null;
  return normalizeVideo(snapshot.id, snapshot.data(), buildCategoryIndex(categories), subcategories);
}

export async function getPublishedPlaylistById(
  playlistId: string,
  categories: CatalogCategory[],
  subcategories: Map<string, string>,
): Promise<Playlist | null> {
  if (!db) {
    throw new CatalogLoadError('configuration', 'Firebase não está configurado para este build.');
  }
  const firestore = db;
  const meta = await getDoc(doc(firestore, 'catalogMeta', 'current'));
  if (!meta.exists() || meta.get('status') !== 'ready') {
    throw new CatalogLoadError('query', 'O catálogo Firestore ainda não está ativo.');
  }
  const snapshot = await getDoc(doc(firestore, 'playlists', playlistId));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  if (data.status !== 'published' || data.playlistValidated !== true) return null;
  const category = buildCategoryIndex(categories).byId.get(data.categoryId);
  if (!category) return null;
  const videoIds = Array.isArray(data.videoIds)
    ? data.videoIds.filter((id: unknown): id is string => typeof id === 'string')
    : [];
  const [seasonSnapshot, episodeSnapshot] = await Promise.all([
    getDocs(query(collection(db, 'seasons'), where('playlistId', '==', playlistId), orderBy('order', 'asc'), limit(PAGE_SIZE))),
    getDocs(query(collection(db, 'episodes'), where('playlistId', '==', playlistId), orderBy('order', 'asc'), limit(PAGE_SIZE))),
  ]);
  const seasons: Season[] = seasonSnapshot.docs.map((season) => ({
    id: season.id,
    title: season.get('title') || '',
    order: season.get('order') || 0,
    episodeIds: episodeSnapshot.docs
      .filter((episode) => episode.get('seasonId') === season.id)
      .sort((left, right) => (left.get('order') || 0) - (right.get('order') || 0))
      .map((episode) => episode.get('videoId') as string),
  }));
  const subcategoryName = typeof data.subcategoryId === 'string'
    ? subcategories.get(data.subcategoryId)
    : typeof data.gameId === 'string'
      ? subcategories.get(data.gameId)
      : undefined;
  return {
    id: snapshot.id,
    name: data.title || '',
    category: category.legacyCategory || category.name,
    ...(subcategoryName ? { subcategory: subcategoryName } : {}),
    description: data.description || '',
    thumbnail: data.thumbnailUrl || '',
    videoCount: videoIds.length || seasons.reduce((total, season) => total + season.episodeIds.length, 0),
    videoIds,
    ...(seasons.length ? { seasons } : {}),
    ...(typeof data.creator === 'string' ? { creator: data.creator } : {}),
  };
}

export async function getPublishedVideosByIds(
  videoIds: string[],
  categories: CatalogCategory[],
  subcategories: Map<string, string>,
): Promise<Video[]> {
  if (!db) {
    throw new CatalogLoadError('configuration', 'Firebase não está configurado para este build.');
  }
  const firestore = db;
  const meta = await getDoc(doc(firestore, 'catalogMeta', 'current'));
  if (!meta.exists() || meta.get('status') !== 'ready') {
    throw new CatalogLoadError('query', 'O catálogo Firestore ainda não está ativo.');
  }
  const uniqueIds = [...new Set(videoIds)];
  const snapshots = await Promise.all(
    Array.from({ length: Math.ceil(uniqueIds.length / 30) }, (_, index) => {
      const ids = uniqueIds.slice(index * 30, (index + 1) * 30);
      return ids.length
        ? getDocs(query(
          collection(firestore, 'videos'),
          where('status', '==', 'published'),
          where('playbackValidated', '==', true),
          where(documentId(), 'in', ids),
        ))
        : Promise.resolve(null);
    }),
  );
  const videoById = new Map<string, Video>();
  const categoryIndex = buildCategoryIndex(categories);
  snapshots.forEach((snapshot) => snapshot?.docs.forEach((item) => {
    const video = normalizeVideo(item.id, item.data(), categoryIndex, subcategories);
    if (video) videoById.set(video.id, video);
  }));
  return uniqueIds.map((id) => videoById.get(id)).filter((video): video is Video => Boolean(video));
}
