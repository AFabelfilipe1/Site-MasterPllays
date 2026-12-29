import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import VideoPlayer from '../components/VideoPlayer';
import CommentsSection from '../components/CommentsSection';
import {
  isValidYouTubeId,
  getPlaylistSeason,
  getVideoIdQueue,
} from '../types/data';
import type { Playlist, Video } from '../types';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import {
  listFavorites,
  saveHistoryItem,
  setFavorite,
} from '../services/profileService';

const VideoDetails: React.FC = () => {
  const { videoId } = useParams<{ videoId: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { activeProfile } = useProfiles();
  const { playlists, loading: catalogLoading, getVideoById, getPlaylistById, getVideosByIds } = useCatalog();
  const [currentVideo, setCurrentVideo] = useState<Video | null>(null);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [playbackQueue, setPlaybackQueue] = useState<Video[]>([]);
  const [loadError, setLoadError] = useState('');
  const [autoPlay, setAutoPlay] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const position = Number(searchParams.get('position') ?? 0);
  const restart = searchParams.get('restart') === '1';

  useEffect(() => {
    let active = true;
    if (!videoId || catalogLoading) return () => { active = false; };
    setCurrentVideo(null);
    setPlaylist(null);
    setPlaybackQueue([]);
    setLoadError('');
    void getVideoById(videoId)
      .then((video) => {
        if (active) setCurrentVideo(video);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar o vídeo.');
      });
    return () => { active = false; };
  }, [videoId, catalogLoading, getVideoById]);

  useEffect(() => {
    if (!user || !activeProfile || !currentVideo) {
      setIsFavorite(false);
      return;
    }
    void listFavorites(user.uid, activeProfile.id).then((items) =>
      setIsFavorite(items.includes(currentVideo.id)),
    );
  }, [user, activeProfile, currentVideo]);

  useEffect(() => {
    let active = true;
    if (!currentVideo || catalogLoading) return () => { active = false; };
    void (async () => {
      const playlistId = currentVideo.playlistIds?.[0]
        ?? playlists.find((item) =>
          item.videoIds.includes(currentVideo.id)
          || item.seasons?.some((season) => season.episodeIds.includes(currentVideo.id)),
        )?.id;
      if (!playlistId) {
        if (active) {
          setPlaylist(null);
          setPlaybackQueue([currentVideo]);
        }
        return;
      }
      const result = await getPlaylistById(playlistId);
      if (!active) return;
      setPlaylist(result);
      const queue = result ? await getVideosByIds(getVideoIdQueue(result)) : [currentVideo];
      if (active) setPlaybackQueue(queue.length ? queue : [currentVideo]);
    })().catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os episódios.');
    });
    return () => { active = false; };
  }, [currentVideo, catalogLoading, playlists, getPlaylistById, getVideosByIds]);

  const savePlayback = (
    positionSeconds: number,
    durationSeconds: number,
    completed = false,
  ) => {
    if (!user || !activeProfile || !currentVideo) return;
    const safeDuration = Math.max(0, durationSeconds);
    const progressPercent =
      safeDuration > 0
        ? Math.max(0, Math.min(100, (positionSeconds / safeDuration) * 100))
        : 0;
    void saveHistoryItem(user.uid, activeProfile.id, {
      videoId: currentVideo.id,
      positionSeconds: completed ? 0 : Math.max(0, positionSeconds),
      durationSeconds: safeDuration,
      progressPercent: completed ? 100 : progressPercent,
      completed,
      updatedAt: Date.now(),
    });
  };

  const toggleFavorite = async () => {
    if (!user || !activeProfile || !currentVideo) return;
    await setFavorite(
      user.uid,
      activeProfile.id,
      currentVideo.id,
      !isFavorite,
    );
    setIsFavorite((current) => !current);
  };

  const currentIndex = playbackQueue.findIndex(
    (item) => item.id === currentVideo?.id,
  );
  const hasPrevious = currentIndex > 0;
  const hasNext =
    currentIndex >= 0 && currentIndex < playbackQueue.length - 1;
  const nextVideo = hasNext ? playbackQueue[currentIndex + 1] : null;

  const selectEpisode = (video: Video) => setCurrentVideo(video);
  const selectPrevious = () => {
    if (hasPrevious) setCurrentVideo(playbackQueue[currentIndex - 1]);
  };
  const selectNext = () => {
    if (hasNext) setCurrentVideo(playbackQueue[currentIndex + 1]);
  };

  if (catalogLoading) {
    return <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-center text-gray-400">Carregando vídeo...</main>;
  }
  if (loadError) {
    return <main role="alert" className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-center text-red-200">{loadError}</main>;
  }
  if (!currentVideo) {
    return (
      <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white">
        <div className="mx-auto max-w-4xl rounded-3xl border border-white/[0.08] bg-white/[0.03] p-8 text-center shadow-xl sm:p-12">
          <h1 className="text-2xl font-bold">Vídeo não encontrado</h1>
          <p className="mt-3 text-gray-400">
            Este conteúdo não está disponível na biblioteca atual.
          </p>
          <Link
            to="/videos"
            className="mt-6 inline-flex rounded-full bg-red-600 px-5 py-3 font-semibold transition hover:bg-red-500"
          >
            Voltar para os vídeos
          </Link>
        </div>
      </main>
    );
  }

  const validYouTubeId = isValidYouTubeId(currentVideo.youtubeId);
  const videoUrl = validYouTubeId
    ? `https://www.youtube.com/embed/${currentVideo.youtubeId}`
    : '';

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white">
      <article className="mx-auto max-w-6xl">
        <Link
          to="/videos"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-red-300 transition hover:text-white"
        >
          ← Voltar para a biblioteca
        </Link>

        <h1 className="mb-4 text-3xl font-black tracking-tight sm:text-4xl">
          {currentVideo.title}
        </h1>
        {user && activeProfile && (
          <button
            type="button"
            onClick={() => void toggleFavorite()}
            className={`mb-5 rounded-full border px-4 py-2 text-sm font-semibold ${
              isFavorite
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-white/10 bg-white/[0.03] text-gray-300'
            }`}
            aria-pressed={isFavorite}
          >
            {isFavorite ? '♥ Favoritado' : '♡ Adicionar aos favoritos'}
          </button>
        )}
        <div className="mb-6 flex flex-wrap gap-2 text-xs text-gray-300 sm:text-sm">
          {currentVideo.category && (
            <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-red-200">
              Categoria: {currentVideo.category}
            </span>
          )}
          {currentVideo.subcategory && (
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
              {currentVideo.subcategory}
            </span>
          )}
          {currentVideo.duration && (
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
              Duração: {currentVideo.duration}
            </span>
          )}
          {currentVideo.creator && (
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
              Por {currentVideo.creator}
            </span>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,0.8fr)]">
          <div>
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl shadow-black/30">
              {validYouTubeId ? (
                <VideoPlayer
                  key={currentVideo.id}
                  videoUrl={videoUrl}
                  startAt={restart ? 0 : position}
                  restart={restart}
                  onProgress={(positionSeconds, durationSeconds) =>
                    savePlayback(positionSeconds, durationSeconds)
                  }
                  onEnded={() => {
                    savePlayback(0, 0, true);
                    if (autoPlay) selectNext();
                  }}
                />
              ) : (
                <div className="flex aspect-video items-center justify-center p-6 text-center text-gray-400">
                  Este vídeo não possui um endereço de reprodução válido.
                </div>
              )}
            </div>

            {currentVideo.description && (
              <p className="mt-6 whitespace-pre-wrap leading-relaxed text-gray-300">
                {currentVideo.description}
              </p>
            )}
          </div>

          {playbackQueue.length > 1 && (
            <aside
              className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-4"
              aria-label="Lista de episódios"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="font-bold text-white">Episódios</h2>
                <label className="flex items-center gap-2 text-xs text-gray-400">
                  <input
                    type="checkbox"
                    checked={autoPlay}
                    onChange={(event) => setAutoPlay(event.target.checked)}
                    className="h-4 w-4 accent-red-500"
                  />
                  Próximo automático
                </label>
              </div>

              <div className="space-y-2">
                {playbackQueue.map((episode, episodeIndex) => {
                  const isCurrent = episode.id === currentVideo.id;
                  const season = playlist
                    ? getPlaylistSeason(playlist, episode.id)
                    : undefined;

                  return (
                    <button
                      key={episode.id}
                      type="button"
                      onClick={() => selectEpisode(episode)}
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${
                        isCurrent
                          ? 'border-red-500/50 bg-red-500/10'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <img
                        src={episode.thumbnail}
                        alt=""
                        className="h-16 w-24 shrink-0 rounded-lg object-cover"
                        loading="lazy"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs text-red-300">
                          {season?.title
                            ? `${season.title} · `
                            : ''}
                          Episódio {episode.episodeNumber ?? episodeIndex + 1}
                        </span>
                        <span className="mt-1 block line-clamp-2 text-sm font-medium text-white">
                          {episode.title}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={selectPrevious}
                  disabled={!hasPrevious}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={selectNext}
                  disabled={!hasNext}
                  className="rounded-full bg-red-600 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Próximo
                </button>
              </div>

              {nextVideo && (
                <p className="mt-3 text-xs text-gray-400">
                  Próximo: {nextVideo.title}
                </p>
              )}
            </aside>
          )}
        </div>

        <CommentsSection videoId={currentVideo.id} />
      </article>
    </main>
  );
};

export default VideoDetails;
