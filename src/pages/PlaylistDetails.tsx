import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import VideoModal from '../components/VideoModal';
import {
  getVideoIdQueue,
  isValidYouTubeId,
} from '../types/data';
import type { Playlist, Video } from '../types';
import { useCatalog } from '../hooks/useCatalog';

const PlaylistDetails: React.FC = () => {
  const { playlistId } = useParams<{ playlistId: string }>();
  const { getPlaylistById, getVideosByIds, loading: catalogLoading } = useCatalog();
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [episodes, setEpisodes] = useState<Video[]>([]);
  const [loadError, setLoadError] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);

  useEffect(() => {
    let active = true;
    if (!playlistId || catalogLoading) return () => { active = false; };
    setPlaylist(null);
    setEpisodes([]);
    setLoadError('');
    void getPlaylistById(playlistId)
      .then(async (result) => {
        if (!active || !result) return;
        const orderedVideos = await getVideosByIds(getVideoIdQueue(result));
        if (active) {
          setPlaylist(result);
          setEpisodes(orderedVideos);
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar a playlist.');
      });
    return () => { active = false; };
  }, [playlistId, catalogLoading, getPlaylistById, getVideosByIds]);

  if (catalogLoading) {
    return <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-center text-gray-400">Carregando playlist...</main>;
  }

  if (loadError) {
    return <main role="alert" className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-center text-red-200">{loadError}</main>;
  }

  if (!playlist) {
    return (
      <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white">
        <div className="mx-auto max-w-4xl rounded-3xl border border-white/[0.08] bg-white/[0.03] p-8 text-center">
          <h1 className="text-2xl font-bold">Playlist não encontrada</h1>
          <p className="mt-3 text-gray-400">
            Esta coleção não está disponível na biblioteca atual.
          </p>
          <Link
            to="/videos"
            className="mt-6 inline-flex rounded-full bg-red-600 px-5 py-3 font-semibold"
          >
            Voltar para os vídeos
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white">
      <div className="mx-auto max-w-6xl">
        <Link
          to="/videos"
          className="mb-6 inline-flex text-sm font-medium text-red-300 hover:text-white"
        >
          ← Voltar para os vídeos
        </Link>

        <header className="mb-8 grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
          <img
            src={playlist.thumbnail}
            alt={`Miniatura da playlist ${playlist.name}`}
            className="aspect-video w-full rounded-2xl object-cover"
          />
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-red-400">
              Playlist
            </p>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              {playlist.name}
            </h1>
            <p className="mt-3 max-w-3xl leading-relaxed text-gray-400">
              {playlist.description}
            </p>
            <p className="mt-4 text-sm text-gray-500">
              {episodes.length} episódio{episodes.length === 1 ? '' : 's'}
              {playlist.creator ? ` · ${playlist.creator}` : ''}
            </p>
          </div>
        </header>

        {playlist.seasons?.length ? (
          <div className="space-y-8">
            {[...playlist.seasons]
              .sort((left, right) => left.order - right.order)
              .map((season) => {
                const seasonEpisodes = season.episodeIds
                  .map((episodeId) =>
                    episodes.find((episode) => episode.id === episodeId),
                  )
                  .filter(
                    (episode): episode is Video =>
                      Boolean(episode && isValidYouTubeId(episode.youtubeId)),
                  );

                return (
                  <section key={season.id} aria-label={season.title}>
                    <h2 className="mb-4 text-xl font-bold">{season.title}</h2>
                    {seasonEpisodes.length ? (
                      <EpisodeGrid
                        episodes={seasonEpisodes}
                        onSelect={setSelectedVideo}
                      />
                    ) : (
                      <EmptyEpisodes />
                    )}
                  </section>
                );
              })}
          </div>
        ) : episodes.length ? (
          <section aria-label="Episódios">
            <h2 className="mb-4 text-xl font-bold">Episódios</h2>
            <EpisodeGrid
              episodes={episodes.filter((episode) =>
                isValidYouTubeId(episode.youtubeId),
              )}
              onSelect={setSelectedVideo}
            />
          </section>
        ) : (
          <EmptyEpisodes />
        )}
      </div>

      <VideoModal
        video={selectedVideo}
        isOpen={Boolean(selectedVideo)}
        playlistVideos={episodes.filter((episode) =>
          isValidYouTubeId(episode.youtubeId),
        )}
        playlist={playlist}
        onClose={() => setSelectedVideo(null)}
      />
    </main>
  );
};

function EmptyEpisodes() {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-8 text-center">
      <p className="font-semibold text-white">
        Nenhum episódio disponível
      </p>
      <p className="mt-2 text-sm text-gray-400">
        Esta temporada ainda não possui vídeos com endereço de reprodução válido.
      </p>
    </div>
  );
}

function EpisodeGrid({
  episodes,
  onSelect,
}: {
  episodes: Video[];
  onSelect: (video: Video) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {episodes.map((episode, index) => (
        <button
          key={episode.id}
          type="button"
          onClick={() => onSelect(episode)}
          className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] text-left transition hover:-translate-y-1 hover:border-red-500/30"
        >
          <div className="relative aspect-video">
            <img
              src={episode.thumbnail}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <span className="absolute bottom-3 right-3 rounded-md bg-black/80 px-2 py-1 text-xs">
              Episódio {episode.episodeNumber ?? index + 1}
            </span>
          </div>
          <div className="p-4">
            <h3 className="font-bold text-white group-hover:text-red-300">
              {episode.title}
            </h3>
            {episode.duration && (
              <p className="mt-2 text-sm text-gray-400">{episode.duration}</p>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

export default PlaylistDetails;
