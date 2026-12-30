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
import { CatalogContext, type CatalogContextValue } from './CatalogStore';
import {
  fetchNextPublishedVideos,
  getPublishedPlaylistById,
  getPublishedVideoById,
  getPublishedVideosByIds,
  loadFirestoreCatalog,
  classifyCatalogError,
  subscribeToCatalogMeta,
  withCatalogTimeout,
} from '../services/catalogService';

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<CatalogContextValue['errorKind']>(null);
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

  const reload = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setStatus('loading');
    setLoading(true);
    setError(null);
    setErrorKind(null);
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
      setNotice(null);
      setStatus('ready');
    } catch (loadError) {
      if (generation !== loadGeneration.current) return;
      const failure = classifyCatalogError(loadError);
      console.error('Falha ao carregar o catálogo:', loadError);
      setError(failure.message);
      setErrorKind(failure.kind);
      setNotice(null);
      setStatus('error');
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let initialSnapshotSeen = false;
    const refresh = () => {
      if (active) void reload();
    };
    const unsubscribe = subscribeToCatalogMeta(() => {
      if (!active) return;
      if (!initialSnapshotSeen) {
        initialSnapshotSeen = true;
        return;
      }
      refresh();
    }, (catalogError) => {
      if (!active) return;
      loadGeneration.current += 1;
      const failure = classifyCatalogError(catalogError);
      console.error('Falha ao observar o catálogo Firestore:', catalogError);
      setLoading(false);
      setStatus('error');
      setError(failure.message);
      setErrorKind(failure.kind);
      setNotice(null);
    });
    refresh();
    return () => {
      active = false;
      loadGeneration.current += 1;
      unsubscribe?.();
    };
  }, [reload]);

  useEffect(() => {
    if (errorKind !== 'connection') return undefined;
    const retryWhenOnline = () => {
      void reload();
    };
    window.addEventListener('online', retryWhenOnline);
    return () => window.removeEventListener('online', retryWhenOnline);
  }, [errorKind, reload]);

  const loadMoreVideos = useCallback(async () => {
    if (source !== 'firestore' || !hasMoreVideos) return;
    setError(null);
    setErrorKind(null);
    try {
      const next = await withCatalogTimeout(fetchNextPublishedVideos(
          categoryRecords.current,
          subcategoryNames.current,
          videoCursor.current,
        ));
      setVideos((current) => {
        const existingIds = new Set(current.map((video) => video.id));
        return [...current, ...next.videos.filter((video) => !existingIds.has(video.id))];
      });
      videoCursor.current = next.cursor;
      setHasMoreVideos(next.hasMore);
    } catch (loadError) {
      const failure = classifyCatalogError(loadError);
      setError(failure.message);
      setErrorKind(failure.kind);
    }
  }, [hasMoreVideos, source]);

  const getVideoById = useCallback(async (videoId: string) => {
    const cached = videos.find((video) => video.id === videoId);
    if (cached) return cached;
    return withCatalogTimeout(getPublishedVideoById(
      videoId,
      categoryRecords.current,
      subcategoryNames.current,
    ));
  }, [videos]);

  const getPlaylistById = useCallback(async (playlistId: string) => {
    const cached = playlists.find((playlist) => playlist.id === playlistId);
    if (cached) return cached;
    return withCatalogTimeout(getPublishedPlaylistById(
      playlistId,
      categoryRecords.current,
      subcategoryNames.current,
    ));
  }, [playlists]);

  const getVideosByIds = useCallback(async (videoIds: string[]) => {
    const cachedVideos = new Map(videos.map((video) => [video.id, video]));
    const missingIds = videoIds.filter((videoId) => !cachedVideos.has(videoId));
    if (!missingIds.length) return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
    const fetched = await withCatalogTimeout(getPublishedVideosByIds(
      missingIds,
      categoryRecords.current,
      subcategoryNames.current,
    ));
    fetched.forEach((video) => cachedVideos.set(video.id, video));
    return videoIds.map((videoId) => cachedVideos.get(videoId)).filter((video): video is Video => Boolean(video));
  }, [videos]);

  const value = useMemo<CatalogContextValue>(() => ({
    status,
    loading,
    error,
    errorKind,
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
    status, loading, error, errorKind, notice, source, videos, playlists, categories, games,
    hasMoreVideos, loadMoreVideos, reload, getVideoById, getPlaylistById,
    getVideosByIds,
  ]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}
