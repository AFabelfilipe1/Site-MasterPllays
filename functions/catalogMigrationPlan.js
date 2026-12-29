const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const slugify = (value) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const youtubeEmbedUrl = (id) => `https://www.youtube.com/embed/${id}`;

const getYoutubeId = (video) => {
  if (typeof video.youtubeId === 'string' && YOUTUBE_ID_PATTERN.test(video.youtubeId)) {
    return video.youtubeId;
  }

  return '';
};

const checkUniqueIds = (collection, name, issues) => {
  const seen = new Set();
  for (const record of collection) {
    if (seen.has(record.id)) {
      issues.push({ code: 'duplicate-id', collection: name, id: record.id });
    }
    seen.add(record.id);
  }
};

export function createCatalogMigrationPlan({
  videos,
  playlists,
  categories,
  migratedAt = Date.now(),
}) {
  const issues = [];
  checkUniqueIds(videos, 'videos', issues);
  checkUniqueIds(playlists, 'playlists', issues);
  checkUniqueIds(categories, 'categories', issues);

  const categoryByLegacyName = new Map();
  const categoryDocuments = categories.map((category, order) => {
    if (category.legacyCategory) {
      categoryByLegacyName.set(category.legacyCategory, category);
    }
    categoryByLegacyName.set(category.label, category);
    return {
      id: category.id,
      name: category.label,
      description: '',
      slug: slugify(category.id),
      ...(category.legacyCategory ? { legacyCategory: category.legacyCategory } : {}),
      active: true,
      order,
      createdAt: migratedAt,
      updatedAt: migratedAt,
    };
  });
  const subcategoryNames = new Map();
  for (const category of categories) {
    for (const name of category.subcategories) {
      subcategoryNames.set(`${category.id}:${name}`, { categoryId: category.id, name });
    }
  }
  for (const record of [...videos, ...playlists]) {
    if (!record.subcategory) continue;
    const category = categoryByLegacyName.get(record.category);
    if (!category) {
      issues.push({ code: 'missing-category', recordId: record.id, category: record.category });
      continue;
    }
    subcategoryNames.set(`${category.id}:${record.subcategory}`, {
      categoryId: category.id,
      name: record.subcategory,
    });
  }
  const subcategories = [...subcategoryNames.values()].map(({ categoryId, name }, order) => ({
    id: `${categoryId}-${slugify(name)}`,
    name,
    categoryId,
    slug: slugify(name),
    description: '',
    active: true,
    order,
    createdAt: migratedAt,
    updatedAt: migratedAt,
  }));
  const subcategoryByName = new Map(
    subcategories.map((subcategory) => [`${subcategory.categoryId}:${subcategory.name}`, subcategory]),
  );

  const gameplay = categories.find((category) => category.id === 'gameplay');
  const gameNames = gameplay ? gameplay.subcategories : [];
  const games = gameNames.map((name, order) => ({
    id: slugify(name),
    name,
    slug: slugify(name),
    categoryId: gameplay.id,
    description: '',
    active: true,
    order,
    createdAt: migratedAt,
    updatedAt: migratedAt,
  }));
  const gameByName = new Map(games.map((game) => [game.name, game]));

  const videoById = new Map(videos.map((video) => [video.id, video]));
  const videoIdsByPlaylist = new Map();
  for (const playlist of playlists) {
    const directReferences = Array.isArray(playlist.videoIds) ? playlist.videoIds : [];
    const seasonReferences = Array.isArray(playlist.seasons)
      ? playlist.seasons.flatMap((season) => season.episodeIds || [])
      : [];
    const references = [...new Set([...directReferences, ...seasonReferences])];
    for (const videoId of references) {
      if (!videoById.has(videoId)) {
        issues.push({ code: 'missing-video-reference', playlistId: playlist.id, videoId });
      }
      if (!videoIdsByPlaylist.has(videoId)) videoIdsByPlaylist.set(videoId, []);
      videoIdsByPlaylist.get(videoId).push(playlist.id);
    }
  }

  const videoDocuments = videos.map((video, order) => {
    const category = categoryByLegacyName.get(video.category);
    const subcategory = category && video.subcategory
      ? subcategoryByName.get(`${category.id}:${video.subcategory}`)
      : undefined;
    const game = category?.id === 'gameplay' && video.subcategory
      ? gameByName.get(video.subcategory)
      : undefined;
    const youtubeId = getYoutubeId(video);
    const published = Boolean(youtubeId && category && video.title.trim());
    if (!youtubeId) {
      issues.push({
        code: 'invalid-playback',
        collection: 'videos',
        id: video.id,
        title: video.title,
        reason: 'No valid legacy YouTube video ID; retained as draft.',
      });
    }
    if (!category) {
      issues.push({ code: 'missing-category', recordId: video.id, category: video.category });
    }
    return {
      id: video.id,
      title: video.title,
      description: video.description || '',
      thumbnailUrl: video.thumbnail || '',
      playbackUrl: youtubeId ? youtubeEmbedUrl(youtubeId) : '',
      playbackValidated: Boolean(youtubeId),
      categoryId: category?.id || '',
      ...(subcategory ? { subcategoryId: subcategory.id } : {}),
      ...(game ? { gameId: game.id } : {}),
      playlistIds: [...new Set(videoIdsByPlaylist.get(video.id) || [])],
      status: published ? 'published' : 'draft',
      duration: video.duration || '',
      createdAt: migratedAt,
      updatedAt: migratedAt,
      ...(published ? { publishedAt: migratedAt } : {}),
      createdBy: null,
      order,
      ...(youtubeId ? { youtubeId } : {}),
      ...(video.views ? { views: video.views } : {}),
      ...(video.uploadDate ? { uploadDate: video.uploadDate } : {}),
      ...(typeof video.isNew === 'boolean' ? { isNew: video.isNew } : {}),
      ...(typeof video.isFeatured === 'boolean' ? { isFeatured: video.isFeatured } : {}),
      ...(video.creator ? { creator: video.creator } : {}),
      ...(video.tags ? { tags: [...video.tags] } : {}),
    };
  });
  const videoDocumentsById = new Map(videoDocuments.map((video) => [video.id, video]));

  const seasonDocuments = [];
  const episodeDocuments = [];
  const playlistDocuments = playlists.map((playlist, order) => {
    const category = categoryByLegacyName.get(playlist.category);
    const subcategory = category && playlist.subcategory
      ? subcategoryByName.get(`${category.id}:${playlist.subcategory}`)
      : undefined;
    const game = category?.id === 'gameplay' && playlist.subcategory
      ? gameByName.get(playlist.subcategory)
      : undefined;
    const playlistSeasons = Array.isArray(playlist.seasons) ? playlist.seasons : [];
    const seasonIds = playlistSeasons.map((season) => season.id);
    playlistSeasons.forEach((season, seasonOrder) => {
      seasonDocuments.push({
        id: season.id,
        playlistId: playlist.id,
        title: season.title,
        description: '',
        seasonNumber: seasonOrder + 1,
        order: season.order ?? seasonOrder,
        createdAt: migratedAt,
        updatedAt: migratedAt,
      });
      season.episodeIds.forEach((videoId, episodeOrder) => {
        const video = videoById.get(videoId);
        if (!video) {
          issues.push({ code: 'missing-video-reference', seasonId: season.id, videoId });
          return;
        }
        episodeDocuments.push({
          id: `${season.id}-${videoId}`,
          playlistId: playlist.id,
          seasonId: season.id,
          videoId,
          episodeNumber: video.episodeNumber ?? episodeOrder + 1,
          title: video.title,
          description: video.description || '',
          order: episodeOrder,
          createdAt: migratedAt,
          updatedAt: migratedAt,
        });
      });
    });
    const seasonVideoIds = playlistSeasons.flatMap((season) => season.episodeIds || []);
    const referencedVideoIds = [...new Set([...(playlist.videoIds || []), ...seasonVideoIds])];
    const referencedVideos = referencedVideoIds.map((videoId) => videoDocumentsById.get(videoId));
    const playlistValidated = referencedVideos.length > 0
      && referencedVideos.every((video) => video?.status === 'published' && video.playbackValidated);
    if (!playlistValidated) {
      issues.push({
        code: 'invalid-playlist',
        collection: 'playlists',
        id: playlist.id,
        title: playlist.name,
        reason: 'Playlist has no videos or references videos without validated playback; retained as draft.',
      });
    }
    if (!category) {
      issues.push({ code: 'missing-category', recordId: playlist.id, category: playlist.category });
    }
    return {
      id: playlist.id,
      title: playlist.name,
      description: playlist.description || '',
      thumbnailUrl: playlist.thumbnail || '',
      categoryId: category?.id || '',
      ...(subcategory ? { subcategoryId: subcategory.id } : {}),
      ...(game ? { gameId: game.id } : {}),
      status: playlistValidated ? 'published' : 'draft',
      playlistValidated,
      videoIds: [...(playlist.videoIds || [])],
      seasonIds,
      order,
      createdAt: migratedAt,
      updatedAt: migratedAt,
      ...(playlistValidated ? { publishedAt: migratedAt } : {}),
      ...(playlist.creator ? { creator: playlist.creator } : {}),
      ...(typeof playlist.isNew === 'boolean' ? { isNew: playlist.isNew } : {}),
    };
  });

  for (const document of [...videoDocuments, ...playlistDocuments]) {
    const duplicate = document.thumbnailUrl && !/^https:\/\//i.test(document.thumbnailUrl);
    if (duplicate) {
      issues.push({
        code: 'invalid-thumbnail-url',
        collection: document.playbackUrl !== undefined ? 'videos' : 'playlists',
        id: document.id,
      });
    }
    checkUniqueIds(seasonDocuments, 'seasons', issues);
    checkUniqueIds(episodeDocuments, 'episodes', issues);
  }

  const collections = {
    videos: videoDocuments,
    categories: categoryDocuments,
    subcategories,
    games,
    playlists: playlistDocuments,
    seasons: seasonDocuments,
    episodes: episodeDocuments,
  };
  return {
    migratedAt,
    collections,
    issues,
    summary: Object.fromEntries(
      Object.entries(collections).map(([name, records]) => [name, records.length]),
    ),
  };
}

export function validateCatalogDocument(document, collection) {
  if (!document || typeof document.id !== 'string' || !document.id.trim()) {
    return { valid: false, reason: 'A stable document ID is required.' };
  }
  if (collection === 'videos') {
    const validPlayback = typeof document.youtubeId === 'string'
      && YOUTUBE_ID_PATTERN.test(document.youtubeId)
      && document.playbackUrl === youtubeEmbedUrl(document.youtubeId)
      && document.playbackValidated === true;
    if (document.status === 'published' && (!document.title?.trim() || !validPlayback)) {
      return { valid: false, reason: 'Published videos need a title and validated YouTube playback.' };
    }
  }
  if (collection === 'playlists' && document.status === 'published') {
    if (!document.title?.trim()
      || document.playlistValidated !== true
      || !Array.isArray(document.videoIds)) {
      return { valid: false, reason: 'Published playlists need a title and validated video references.' };
    }
  }
  if (collection === 'episodes'
    && (!document.playlistId || !document.seasonId || !document.videoId)) {
    return { valid: false, reason: 'Episodes must reference a playlist, season, and video.' };
  }
  return { valid: true };
}
