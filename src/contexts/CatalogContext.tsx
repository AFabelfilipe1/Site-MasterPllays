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
import { db } from '../firebase';
import { CatalogContext, type CatalogContextValue } from './CatalogStore';
import {
  fetchNextPublishedVideos,
  getPublishedPlaylistById,
  getPublishedVideoById,
  getPublishedVideosByIds,
  loadFirestoreCatalog,
  subscribeToCatalogMeta,
} from '../services/catalogService';

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [source, setSource] = useState<'firestore' | 'legacy'>('legacy');
  const [videos, setVideos] = useState<Video[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [games, setGames] = useState<CatalogGame[]>([]);
  const [hasMoreVideos, setHasMoreVideos] = useState(false);
  const categoryRecords = useRef<CatalogCategory[]>([]);
  const subcategoryNames = useRef(new Map<string, string>());
  const videoCursor = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const loadGeneration = useRef(0);

  const reload = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loadFirestoreCatalog();
      if (generation !== loadGeneration.current) return;
      setSource(result.source);
      setVideos(result.videos);
      setPlaylists(result.playlists);
      setCategories(result.categories);
      setGames(result.games);
      setHasMoreVideos(result.hasMoreVideos);
      categoryRecords.current = result.categoryRecords;
      subcategoryNames.current = result.subcategoryNames;
      videoCursor.current = result.videoCursor;
      setNotice(result.error || null);
    } catch (loadError) {
      if (generation !== loadGeneration.current) return;
      setError(loadError instanceof Error ? loadError.message : 'Falha ao carregar o catálogo.');
      setNotice(null);
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) void reload();
    };
    const unsubscribe = subscribeToCatalogMeta(refresh, (catalogError) => {
      if (!active) return;
      setLoading(false);
      setError(catalogError.message || 'Falha ao observar o catálogo Firestore.');
      setNotice(null);
    });
    if (!db || !unsubscribe) refresh();
    return () => {
      active = false;
      loadGeneration.current += 1;
      unsubscribe?.();
    };
  }, [reload]);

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
    return getPublishedVideoById(videoId, categoryRecords.current, subcategoryNames.current);
  }, [videos]);

  const getPlaylistById = useCallback(async (playlistId: string) => {
    const cached = playlists.find((playlist) => playlist.id === playlistId);
    if (cached) return cached;
    return getPublishedPlaylistById(playlistId, categoryRecords.current, subcategoryNames.current);
  }, [playlists]);

  const getVideosByIds = useCallback(async (videoIds: string[]) => {
    const cachedVideos = new Map(videos.map((video) => [video.id, video]));
    const missingIds = videoIds.filter((videoId) => !cachedVideos.has(videoId));
    if (!missingIds.length) return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
    const fetched = await getPublishedVideosByIds(missingIds, categoryRecords.current, subcategoryNames.current);
    fetched.forEach((video) => cachedVideos.set(video.id, video));
    return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
  }, [videos]);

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
