import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import type { ShortComment, ShortContent } from '../types';
import {
  createModerationReport,
  createShortComment,
  hasPublisherPermission,
  listShortComments,
  listShortContent,
  removeShortComment,
  toggleShortLike,
  validateExternalMedia,
} from '../services/shortContentService';
import {
  listShortFavorites,
  setShortFavorite,
} from '../services/profileService';

export default function Stories() {
  const { user } = useAuth();
  const { activeProfile } = useProfiles();
  const [stories, setStories] = useState<ShortContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [comments, setComments] = useState<ShortComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [showPublisher, setShowPublisher] = useState(false);
  const [message, setMessage] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');

  useEffect(() => {
    void listShortContent('story').then((items) => {
      setStories(items);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setCanPublish(false);
      return;
    }
    void hasPublisherPermission(user).then(setCanPublish);
  }, [user]);

  useEffect(() => {
    if (!user || !activeProfile) {
      setFavorites([]);
      return;
    }
    void listShortFavorites(
      user.uid,
      activeProfile.id,
      'story',
    ).then(setFavorites);
  }, [user, activeProfile]);

  const current = stories[index] ?? null;

  useEffect(() => {
    if (!current) {
      setComments([]);
      return;
    }
    void listShortComments(current.id).then(setComments);
  }, [current]);

  const visibleStories = useMemo(() => {
    if (!activeProfile?.personalizationEnabled) return stories;
    return stories;
  }, [activeProfile?.personalizationEnabled, stories]);

  useEffect(() => {
    if (index >= visibleStories.length) setIndex(0);
  }, [index, visibleStories.length]);

  const move = (direction: number) => {
    if (!visibleStories.length) return;
    setIndex(
      (currentIndex) =>
        (currentIndex + direction + visibleStories.length) %
        visibleStories.length,
    );
  };

  const toggleFavorite = async () => {
    if (!user || !activeProfile || !current) return;
    const favored = !favorites.includes(current.id);
    await setShortFavorite(
      user.uid,
      activeProfile.id,
      'story',
      current.id,
      favored,
    );
    setFavorites((items) =>
      favored
        ? [...new Set([...items, current.id])]
        : items.filter((id) => id !== current.id),
    );
  };

  const submitComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !current) return;
    try {
      await createShortComment(
        current.id,
        user,
        commentText,
      );
      setCommentText('');
      setComments(await listShortComments(current.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível comentar.');
    }
  };

  return (
    <main className="min-h-[calc(100vh-4.75rem)] bg-black pt-20 text-white">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <header className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-400">
              Feed vertical
            </p>
            <h1 className="mt-2 text-3xl font-black">Stories</h1>
          </div>
          {canPublish && (
            <button
              type="button"
              onClick={() => setShowPublisher((currentValue) => !currentValue)}
              className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold"
            >
              Publicar Story
            </button>
          )}
        </header>

        {message && (
          <p role="status" className="mb-4 rounded-xl border border-white/10 bg-white/[0.05] p-3 text-sm">
            {message}
          </p>
        )}

        {showPublisher && canPublish && (
          <section className="mb-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h2 className="font-bold">Cadastrar link externo</h2>
            <p className="mt-2 text-sm text-gray-400">
              Upload e validação automática de proporção/duração ainda dependem de Storage e processamento no backend.
            </p>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                const validation = validateExternalMedia(mediaUrl, 'story');
                if (!validation.valid) {
                  setMessage(validation.message);
                  return;
                }
                const durationSeconds = Number(duration);
                if (
                  !Number.isFinite(durationSeconds) ||
                  durationSeconds <= 0 ||
                  durationSeconds > 180
                ) {
                  setMessage('A duração deve estar entre 1 e 180 segundos.');
                  return;
                }
                setMessage(
                  'Validação básica concluída. A publicação exige backend para verificar 9:16, duração e disponibilidade.',
                );
              }}
            >
              <input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} placeholder="Título" className="rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              <input type="number" value={duration} onChange={(event) => setDuration(event.target.value)} min="1" max="180" required placeholder="Duração em segundos" className="rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              <input type="url" value={mediaUrl} onChange={(event) => setMediaUrl(event.target.value)} required placeholder="https://..." className="rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3 sm:col-span-2" />
              <button type="submit" className="rounded-full bg-red-600 px-5 py-3 font-semibold sm:col-span-2">
                Validar antes de publicar
              </button>
            </form>
          </section>
        )}

        {loading ? (
          <div className="rounded-3xl border border-white/10 p-12 text-center text-gray-400">
            Carregando Stories...
          </div>
        ) : !visibleStories.length ? (
          <div className="mx-auto max-w-md rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
            <div className="text-5xl">📱</div>
            <h2 className="mt-5 text-xl font-bold">Nenhum Story publicado</h2>
            <p className="mt-2 text-sm text-gray-400">
              Esta seção não contém vídeos fictícios. Conteúdos reais aparecerão após validação e publicação.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <section className="mx-auto flex w-full max-w-md items-center" aria-label="Player vertical">
              <div className="relative mx-auto aspect-[9/16] w-full max-h-[78vh] overflow-hidden rounded-3xl border border-white/10 bg-zinc-950">
                {current?.thumbnailUrl ? (
                  <img src={current.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <iframe src={current?.mediaUrl} title={current?.title} className="h-full w-full" allowFullScreen />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 p-5">
                  <p className="text-xs text-red-300">{current?.creatorName}</p>
                  <h2 className="mt-1 font-bold">{current?.title}</h2>
                </div>
                <div className="absolute inset-y-0 right-3 flex flex-col justify-center gap-2">
                  <button type="button" onClick={() => move(-1)} aria-label="Story anterior" className="rounded-full bg-black/60 px-3 py-2">↑</button>
                  <button type="button" onClick={() => move(1)} aria-label="Próximo Story" className="rounded-full bg-black/60 px-3 py-2">↓</button>
                </div>
              </div>
            </section>

            <aside className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex flex-wrap gap-2">
                {user && (
                  <button type="button" onClick={() => void toggleShortLike(current!.id, user).then(() => setMessage('Curtida atualizada.')).catch((error) => setMessage(error instanceof Error ? error.message : 'Erro ao curtir.'))} className="rounded-full border border-white/10 px-4 py-2 text-sm">Curtir</button>
                )}
                {user && activeProfile && (
                  <button type="button" onClick={() => void toggleFavorite()} className="rounded-full border border-white/10 px-4 py-2 text-sm">
                    {favorites.includes(current!.id) ? 'Remover favorito' : 'Favoritar'}
                  </button>
                )}
                {user && (
                  <button type="button" onClick={() => void createModerationReport(user, { targetType: 'story', targetId: current!.id, reason: window.prompt('Motivo da denúncia') || '' }).then(() => setMessage('Denúncia enviada.')).catch((error) => setMessage(error instanceof Error ? error.message : 'Não foi possível denunciar.'))} className="rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300">Denunciar</button>
                )}
                <button type="button" onClick={() => void navigator.clipboard?.writeText(window.location.href)} className="rounded-full border border-white/10 px-4 py-2 text-sm">Compartilhar</button>
              </div>

              {user ? (
                <form onSubmit={submitComment} className="mt-5">
                  <textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={2000} rows={3} placeholder="Comentar..." className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] p-3" />
                  <button type="submit" className="mt-3 rounded-full bg-red-600 px-5 py-2.5 text-sm">Comentar</button>
                </form>
              ) : (
                <p className="mt-5 text-sm text-gray-400">Entre para curtir, comentar e denunciar.</p>
              )}

              <div className="mt-5 max-h-64 space-y-3 overflow-y-auto">
                {comments.map((comment) => (
                  <article key={comment.id} className="rounded-xl border border-white/[0.08] p-3">
                    <p className="text-sm font-semibold">{comment.authorName}</p>
                    <p className="mt-1 text-sm text-gray-300">{comment.text}</p>
                    {user?.uid === comment.authorId && (
                      <button type="button" onClick={() => void removeShortComment(current!.id, comment.id).then(() => setComments((items) => items.filter((item) => item.id !== comment.id)))} className="mt-2 text-xs text-red-300">Excluir</button>
                    )}
                  </article>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
