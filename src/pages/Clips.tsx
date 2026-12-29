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

const Clips: React.FC = () => {
  const { user } = useAuth();
  const { activeProfile } = useProfiles();
  const [clips, setClips] = useState<ShortContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ShortContent | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [showPublisher, setShowPublisher] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('');
  const [message, setMessage] = useState('');
  const [comments, setComments] = useState<ShortComment[]>([]);
  const [commentText, setCommentText] = useState('');

  useEffect(() => {
    void listShortContent('clip').then((items) => {
      setClips(items);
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
      'clip',
    ).then(setFavorites);
  }, [user, activeProfile]);

  useEffect(() => {
    if (!selected) {
      setComments([]);
      return;
    }
    void listShortComments(selected.id).then(setComments);
  }, [selected]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return clips;
    return clips.filter((clip) =>
      [clip.title, clip.description, clip.game ?? '', clip.creatorName]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  }, [clips, search]);

  const toggleFavorite = async (clip: ShortContent) => {
    if (!user || !activeProfile) return;
    const favored = !favorites.includes(clip.id);
    await setShortFavorite(
      user.uid,
      activeProfile.id,
      'clip',
      clip.id,
      favored,
    );
    setFavorites((current) =>
      favored
        ? [...new Set([...current, clip.id])]
        : current.filter((id) => id !== clip.id),
    );
  };

  const submitComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !selected) return;
    try {
      await createShortComment(
        selected.id,
        user,
        commentText,
      );
      setCommentText('');
      setComments(await listShortComments(selected.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível comentar.');
    }
  };

  const reportSelected = async () => {
    if (!user || !selected) return;
    const reason = window.prompt('Motivo da denúncia do clipe');
    if (!reason?.trim()) return;
    try {
      await createModerationReport(user, {
        targetType: 'clip',
        targetId: selected.id,
        reason,
      });
      setMessage('Denúncia enviada para moderação.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível enviar a denúncia.');
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#09090b] via-[#111114] to-[#09090b] pb-20 pt-28 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-red-400">
              Vídeos horizontais
            </p>
            <h1 className="text-4xl font-black sm:text-5xl">
              Clipes
            </h1>
            <p className="mt-3 max-w-2xl text-gray-400">
              Momentos curtos em formato 16:9. Apenas endereços validados podem ser publicados.
            </p>
          </div>
          {canPublish && (
            <button
              type="button"
              onClick={() => setShowPublisher((current) => !current)}
              className="rounded-full bg-red-600 px-5 py-3 font-semibold"
            >
              Publicar clipe
            </button>
          )}
        </header>

        {message && (
          <p role="status" className="mb-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-gray-300">
            {message}
          </p>
        )}

        {showPublisher && canPublish && (
          <section className="mb-8 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6">
            <h2 className="text-xl font-bold">Adicionar link externo</h2>
            <p className="mt-2 text-sm text-gray-400">
              Upload de arquivo e processamento de vídeo ainda dependem de Firebase Storage e backend de mídia.
            </p>
            <form
              className="mt-5 grid gap-4 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                const validation = validateExternalMedia(mediaUrl, 'clip');
                if (!validation.valid) {
                  setMessage(validation.message);
                  return;
                }
                const durationSeconds = Number(duration);
                if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 300) {
                  setMessage('A duração deve estar entre 1 e 300 segundos.');
                  return;
                }
                setMessage(
                  'Validação básica concluída. A publicação real exige backend de mídia para verificar proporção 16:9, duração e disponibilidade.',
                );
              }}
            >
              <label>
                <span className="mb-2 block text-sm text-gray-300">Título</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              </label>
              <label>
                <span className="mb-2 block text-sm text-gray-300">Duração em segundos</span>
                <input type="number" value={duration} onChange={(event) => setDuration(event.target.value)} min="1" max="300" required className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-2 block text-sm text-gray-300">Descrição</span>
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={3} className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-2 block text-sm text-gray-300">Link HTTPS do vídeo</span>
                <input type="url" value={mediaUrl} onChange={(event) => setMediaUrl(event.target.value)} required className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
              </label>
              <button type="submit" className="rounded-full bg-red-600 px-5 py-3 font-semibold sm:col-span-2">
                Validar antes de publicar
              </button>
            </form>
          </section>
        )}

        <label className="mb-6 block">
          <span className="sr-only">Pesquisar clipes</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar clipes..." className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3" />
        </label>

        {loading ? (
          <p className="rounded-2xl border border-white/[0.08] p-8 text-gray-400">Carregando clipes...</p>
        ) : filtered.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((clip) => (
              <article key={clip.id} className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#111114]">
                <button type="button" onClick={() => setSelected(clip)} className="block aspect-video w-full bg-black">
                  {clip.thumbnailUrl ? (
                    <img src={clip.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-gray-400">Assistir clipe</span>
                  )}
                </button>
                <div className="p-5">
                  <h2 className="font-bold">{clip.title}</h2>
                  {clip.description && <p className="mt-2 line-clamp-2 text-sm text-gray-400">{clip.description}</p>}
                  {user && activeProfile && (
                    <button type="button" onClick={() => void toggleFavorite(clip)} className="mt-4 rounded-full border border-white/10 px-4 py-2 text-sm">
                      {favorites.includes(clip.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <section className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
            <div className="text-5xl">🎬</div>
            <h2 className="mt-5 text-xl font-bold">Nenhum clipe publicado</h2>
            <p className="mt-2 text-gray-400">
              Não há dados fictícios nesta biblioteca. Novos clipes aparecerão após validação e publicação.
            </p>
          </section>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-5xl overflow-y-auto rounded-3xl border border-white/10 bg-[#111114] p-4">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">{selected.title}</h2>
                <p className="text-sm text-gray-400">{selected.creatorName}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Fechar" className="rounded-full bg-white/10 px-3 py-2">×</button>
            </div>
            <div className="aspect-video overflow-hidden rounded-2xl bg-black">
              <iframe src={selected.mediaUrl} title={selected.title} className="h-full w-full" allowFullScreen />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {user && (
                <button type="button" onClick={() => void toggleShortLike(selected.id, user).then(() => setMessage('Curtida atualizada.')).catch((error) => setMessage(error instanceof Error ? error.message : 'Erro ao curtir.'))} className="rounded-full border border-white/10 px-4 py-2">Curtir / descurtir</button>
              )}
              {user && (
                <button type="button" onClick={() => void reportSelected()} className="rounded-full border border-red-500/30 px-4 py-2 text-red-300">Denunciar</button>
              )}
              <button type="button" onClick={() => void navigator.clipboard?.writeText(window.location.href)} className="rounded-full border border-white/10 px-4 py-2">Compartilhar link</button>
            </div>
            {user ? (
              <form onSubmit={submitComment} className="mt-5">
                <textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={2000} rows={3} placeholder="Escreva um comentário..." className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] p-3" />
                <button type="submit" className="mt-3 rounded-full bg-red-600 px-5 py-2.5">Comentar</button>
              </form>
            ) : (
              <p className="mt-5 text-sm text-gray-400">Entre na sua conta para curtir e comentar.</p>
            )}
            <div className="mt-5 space-y-3">
              {comments.map((comment) => (
                <article key={comment.id} className="rounded-xl border border-white/[0.08] p-3">
                  <p className="text-sm font-semibold">{comment.authorName}</p>
                  <p className="mt-1 text-sm text-gray-300">{comment.text}</p>
                  {user?.uid === comment.authorId && (
                    <button type="button" onClick={() => void removeShortComment(selected.id, comment.id).then(() => setComments((current) => current.filter((item) => item.id !== comment.id)))} className="mt-2 text-xs text-red-300">Excluir</button>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default Clips;
