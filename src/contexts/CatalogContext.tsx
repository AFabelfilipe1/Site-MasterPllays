import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import type { ContentCategory, Playlist, Video } from '../types';
import type { CatalogCategory, CatalogGame } from '../types/catalog';
import type { CatalogSnapshot } from '../services/catalogService';
import { db } from '../firebase';
import { CatalogContext, type CatalogContextValue } from './CatalogStore';
import {
  fetchNextPublishedVideos,
  getLegacyCatalogSnapshot,
  getPublishedPlaylistById,
  getPublishedVideoById,
  getPublishedVideosByIds,
  isCatalogBackendUnavailable,
  loadFirestoreCatalog,
  subscribeToCatalogMeta,
} from '../services/catalogService';

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [source, setSource] = useState<'firestore' | 'legacy'>('firestore');
  const [videos, setVideos] = useState<Video[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [games, setGames] = useState<CatalogGame[]>([]);
  const [hasMoreVideos, setHasMoreVideos] = useState(false);
  const categoryRecords = useRef<CatalogCategory[]>([]);
  const subcategoryNames = useRef(new Map<string, string>());
  const videoCursor = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const loadGeneration = useRef(0);

  const applyCatalogSnapshot = useCallback((snapshot: CatalogSnapshot) => {
    setSource(snapshot.source);
    setVideos(snapshot.videos);
    setPlaylists(snapshot.playlists);
    setCategories(snapshot.categories);
    setGames(snapshot.games);
    setHasMoreVideos(snapshot.hasMoreVideos);
    categoryRecords.current = snapshot.categoryRecords;
    subcategoryNames.current = snapshot.subcategoryNames;
    videoCursor.current = snapshot.videoCursor;
  }, []);

  const reload = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loadFirestoreCatalog();
      if (generation !== loadGeneration.current) return;
      applyCatalogSnapshot(result);
      setNotice(result.error || null);
    } catch (loadError) {
      if (generation !== loadGeneration.current) return;
      if (isCatalogBackendUnavailable(loadError)) {
        applyCatalogSnapshot(getLegacyCatalogSnapshot());
        const detail = loadError instanceof Error ? ` (${loadError.message})` : '';
        setNotice(`Catálogo online indisponível${detail}; exibindo o catálogo local.`);
        setError(null);
      } else {
        setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar o catálogo.');
        setNotice(null);
      }
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, [applyCatalogSnapshot]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) void reload();
    };
    const unsubscribe = subscribeToCatalogMeta(refresh, (catalogError) => {
      if (!active) return;
      if (isCatalogBackendUnavailable(catalogError)) {
        applyCatalogSnapshot(getLegacyCatalogSnapshot());
        setLoading(false);
        setError(null);
        setNotice(`Catálogo online indisponível (${catalogError.message}); exibindo o catálogo local.`);
      } else {
        setLoading(false);
        setError(catalogError.message || 'Falha ao observar o catálogo Firestore.');
        setNotice(null);
      }
    });
    if (!db || !unsubscribe) refresh();
    return () => {
      active = false;
      loadGeneration.current += 1;
      unsubscribe?.();
    };
  }, [applyCatalogSnapshot, reload]);

  const loadMoreVideos = useCallback(async () => {
    if (source !== 'firestore' || !hasMoreVideos) return;
    setError(null);
    try {
      const next = await fetchNextPublishedVideos(
        categoryRecords.current,
        subcategoryNames.current,
        videoCursor.current,
      );
      setVideos((current) => {
        const existingIds = new Set(current.map((video) => video.id));
        return [...current, ...next.videos.filter((video) => !existingIds.has(video.id))];
      });
      videoCursor.current = next.cursor;
      setHasMoreVideos(next.hasMore);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar mais vídeos.');
    }
  }, [hasMoreVideos, source]);

  const getVideoById = useCallback(async (videoId: string) => {
    const cached = videos.find((video) => video.id === videoId);
    if (cached) return cached;
    if (source === 'legacy') return null;
    return getPublishedVideoById(videoId, categoryRecords.current, subcategoryNames.current);
  }, [source, videos]);

  const getPlaylistById = useCallback(async (playlistId: string) => {
    const cached = playlists.find((playlist) => playlist.id === playlistId);
    if (cached) return cached;
    if (source === 'legacy') return null;
    return getPublishedPlaylistById(playlistId, categoryRecords.current, subcategoryNames.current);
  }, [playlists, source]);

  const getVideosByIds = useCallback(async (videoIds: string[]) => {
    const cachedVideos = new Map(videos.map((video) => [video.id, video]));
    const missingIds = videoIds.filter((videoId) => !cachedVideos.has(videoId));
    if (!missingIds.length) return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
    if (source === 'legacy') {
      return videoIds
        .map((videoId) => cachedVideos.get(videoId))
        .filter((video): video is Video => Boolean(video));
    }
    const fetched = await getPublishedVideosByIds(missingIds, categoryRecords.current, subcategoryNames.current);
    fetched.forEach((video) => cachedVideos.set(video.id, video));
    return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
  }, [source, videos]);

  const value = useMemo<CatalogContextValue>(() => ({
    loading,
    error,
    notice,
    source,
    videos,
    playlists,
    categories,
    games,
    hasMoreVideos,
    loadMoreVideos,
    reload,
    getVideoById,
    getPlaylistById,
    getVideosByIds,
  }), [
    loading, error, notice, source, videos, playlists, categories, games,
    hasMoreVideos, loadMoreVideos, reload, getVideoById, getPlaylistById,
    getVideosByIds,
  ]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}
