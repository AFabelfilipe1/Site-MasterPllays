export const CATALOG_COLLECTIONS = new Set([
  'videos',
  'categories',
  'subcategories',
  'games',
  'playlists',
  'seasons',
  'episodes',
]);

export function hasCatalogAdminAccess(auth, masterAdminUid) {
  return Boolean(auth
    && auth.token
    && auth.token.admin === true
    && typeof auth.uid === 'string'
    && auth.uid === masterAdminUid);
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const STATUSES = new Set(['draft', 'published', 'unpublished', 'archived']);

export function extractYouTubeId(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:'
    || !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase())) {
    return null;
  }
  let videoId = '';
  if (url.hostname.toLowerCase() === 'youtu.be') {
    videoId = url.pathname.split('/').filter(Boolean)[0] || '';
  } else if (url.pathname === '/watch') {
    videoId = url.searchParams.get('v') || '';
  } else {
    const parts = url.pathname.split('/').filter(Boolean);
    if (['embed', 'shorts', 'live'].includes(parts[0])) videoId = parts[1] || '';
  }
  return YOUTUBE_ID_PATTERN.test(videoId) ? videoId : null;
}

const boundedString = (value, maxLength, required = false) =>
  typeof value === 'string'
  && value.length <= maxLength
  && (!required || Boolean(value.trim()));

const validId = (value) => typeof value === 'string' && ID_PATTERN.test(value);
const validOrder = (value) => Number.isInteger(value) && value >= 0;
const validHttpsUrl = (value) => {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const commonFields = ['id', 'createdAt', 'updatedAt', 'order'];
const fieldsByCollection = {
  videos: [
    ...commonFields, 'title', 'description', 'thumbnailUrl', 'playbackUrl', 'youtubeId',
    'playbackValidated', 'categoryId', 'subcategoryId', 'gameId', 'playlistIds',
    'status', 'duration', 'durationSeconds', 'publishedAt', 'createdBy', 'views',
    'uploadDate', 'isNew', 'isFeatured', 'creator', 'tags',
  ],
  categories: [
    ...commonFields, 'name', 'description', 'slug', 'thumbnailUrl',
    'legacyCategory', 'active',
  ],
  subcategories: [
    ...commonFields, 'name', 'categoryId', 'slug', 'description', 'active',
  ],
  games: [
    ...commonFields, 'name', 'slug', 'categoryId', 'description',
    'thumbnailUrl', 'active',
  ],
  playlists: [
    ...commonFields, 'title', 'description', 'thumbnailUrl', 'categoryId',
    'subcategoryId', 'gameId', 'status', 'playlistValidated', 'videoIds',
    'seasonIds', 'publishedAt', 'creator', 'isNew',
  ],
  seasons: [
    ...commonFields, 'playlistId', 'title', 'description', 'seasonNumber',
  ],
  episodes: [
    ...commonFields, 'playlistId', 'seasonId', 'videoId', 'episodeNumber',
    'title', 'description',
  ],
};

export function validateCatalogInput(collection, id, data) {
  if (!CATALOG_COLLECTIONS.has(collection)) return 'Coleção de catálogo inválida.';
  if (!validId(id)) return 'Identificador de documento inválido.';
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'Os dados enviados são inválidos.';
  if (Object.keys(data).some((key) => !fieldsByCollection[collection].includes(key))) {
    return 'O documento contém campos não permitidos.';
  }
  if (data.id !== undefined && data.id !== id) return 'O ID do documento não corresponde ao conteúdo enviado.';
  if (data.order !== undefined && !validOrder(data.order)) return 'A ordem deve ser um inteiro igual ou maior que zero.';
  if (data.thumbnailUrl !== undefined && !validHttpsUrl(data.thumbnailUrl)) return 'A miniatura deve usar uma URL HTTPS válida.';

  if (collection === 'videos') {
    if (!boundedString(data.title, 160, true)
      || !boundedString(data.description || '', 5000)
      || !boundedString(data.duration || '', 40)
      || (data.durationSeconds !== undefined && (!Number.isFinite(data.durationSeconds) || data.durationSeconds < 0))
      || !validId(data.categoryId)
      || (data.subcategoryId !== undefined && !validId(data.subcategoryId))
      || (data.gameId !== undefined && !validId(data.gameId))
      || !Array.isArray(data.playlistIds || [])
      || (data.playlistIds || []).length > 100
      || (data.playlistIds || []).some((playlistId) => !validId(playlistId))) {
      return 'Os campos do vídeo são inválidos.';
    }
    if (!STATUSES.has(data.status)) return 'Estado de vídeo inválido.';
    if (data.status === 'published' && !extractYouTubeId(data.playbackUrl)) {
      return 'Publicação exige uma URL de vídeo YouTube válida.';
    }
  } else if (collection === 'categories') {
    if (!boundedString(data.name, 100, true)
      || !boundedString(data.description || '', 1000)
      || !boundedString(data.slug, 120, true)
      || typeof data.active !== 'boolean') return 'Os campos da categoria são inválidos.';
  } else if (collection === 'subcategories' || collection === 'games') {
    if (!boundedString(data.name, 100, true)
      || !validId(data.categoryId)
      || !boundedString(data.slug, 120, true)
      || !boundedString(data.description || '', 1000)
      || typeof data.active !== 'boolean') return 'Os campos da categoria vinculada são inválidos.';
  } else if (collection === 'playlists') {
    if (!boundedString(data.title, 160, true)
      || !boundedString(data.description || '', 5000)
      || !validId(data.categoryId)
      || (data.subcategoryId !== undefined && !validId(data.subcategoryId))
      || (data.gameId !== undefined && !validId(data.gameId))
      || !Array.isArray(data.videoIds || [])
      || (data.videoIds || []).length > 100
      || (data.videoIds || []).some((videoId) => !validId(videoId))
      || !Array.isArray(data.seasonIds || [])
      || (data.seasonIds || []).length > 100
      || (data.seasonIds || []).some((seasonId) => !validId(seasonId))) {
      return 'Os campos da playlist são inválidos.';
    }
    if (!STATUSES.has(data.status)) return 'Estado de playlist inválido.';
  } else if (collection === 'seasons') {
    if (!validId(data.playlistId)
      || !boundedString(data.title, 160, true)
      || !boundedString(data.description || '', 5000)
      || !Number.isInteger(data.seasonNumber)
      || data.seasonNumber < 1) return 'Os campos da temporada são inválidos.';
  } else if (collection === 'episodes') {
    if (!validId(data.playlistId)
      || !validId(data.seasonId)
      || !validId(data.videoId)
      || !boundedString(data.title, 160, true)
      || !boundedString(data.description || '', 5000)
      || !Number.isInteger(data.episodeNumber)
      || data.episodeNumber < 1) return 'Os campos do episódio são inválidos.';
  }
  return null;
}
