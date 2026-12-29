import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import {
  clearNotifications,
  deleteNotification,
  deleteNotifications,
  loadOlderNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../services/notificationService';
import type { UserNotification } from '../types';

type Filter = 'all' | 'unread' | 'read';

const kindLabels: Record<UserNotification['kind'], string> = {
  live: 'Live',
  video: 'Vídeo',
  episode: 'Episódio',
  clip: 'Clipe',
  story: 'Story',
  report: 'Denúncia',
  announcement: 'Comunicado',
};

export default function Notifications() {
  const { user, loading: authLoading } = useAuth();
  const { activeProfile, loading: profileLoading } = useProfiles();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!user || !activeProfile) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    return subscribeToNotifications(
      user.uid,
      activeProfile.id,
      (notifications) => {
        setItems((current) => {
          const currentPageIds = new Set(notifications.map((item) => item.id));
          return [
            ...notifications,
            ...current.filter((item) => !currentPageIds.has(item.id)),
          ];
        });
        setHasMore(notifications.length === 100);
        setSelected((previous) =>
          previous.filter((id) => notifications.some((item) => item.id === id)),
        );
        setLoading(false);
      },
      (subscriptionError) => {
        setError(subscriptionError.message);
        setLoading(false);
      },
    );
  }, [user, activeProfile]);

  const visibleItems = useMemo(
    () =>
      items.filter((item) =>
        filter === 'all' ? true : filter === 'unread' ? !item.read : item.read,
      ),
    [items, filter],
  );
  const allVisibleSelected =
    visibleItems.length > 0 &&
    visibleItems.every((item) => selected.includes(item.id));

  const runAction = async (action: () => Promise<void>, message: string) => {
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(message);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Não foi possível concluir a operação.',
      );
    }
  };

  if (authLoading || profileLoading) {
    return <main className="min-h-screen bg-[#09090b] px-4 pt-32 text-white">Carregando...</main>;
  }
  if (!user) {
    return (
      <main className="min-h-screen bg-[#09090b] px-4 pt-32 text-center text-white">
        <h1 className="text-3xl font-bold">Notificações</h1>
        <p className="mt-3 text-gray-400">Entre para consultar suas notificações.</p>
        <Link className="mt-6 inline-block rounded-full bg-red-600 px-5 py-3 font-semibold" to="/auth">
          Entrar
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-red-400">
              Perfil: {activeProfile?.name ?? 'não selecionado'}
            </p>
            <h1 className="text-3xl font-black sm:text-4xl">Notificações</h1>
            <p className="mt-2 text-gray-400">Notificações internas desta conta e deste perfil.</p>
          </div>
          <Link to="/configuracoes" className="rounded-full border border-white/10 px-4 py-2 text-sm hover:bg-white/5">
            Preferências
          </Link>
        </header>

        {!activeProfile ? (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <p>Crie ou selecione um perfil antes de consultar as notificações.</p>
            <Link to="/profiles" className="mt-4 inline-block text-red-300 underline">Gerenciar perfis</Link>
          </section>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {([
                ['all', 'Todas'],
                ['unread', 'Não lidas'],
                ['read', 'Lidas'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`rounded-full border px-4 py-2 text-sm ${filter === value ? 'border-red-500 bg-red-600 text-white' : 'border-white/10 text-gray-300 hover:bg-white/5'}`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                disabled={!items.some((item) => !item.read)}
                onClick={() => void runAction(
                  async () => {
                    await markAllNotificationsRead(user.uid, activeProfile.id);
                    setItems((current) => current.map((item) => ({ ...item, read: true })));
                  },
                  'Notificações marcadas como lidas.',
                )}
                className="ml-auto rounded-full border border-white/10 px-4 py-2 text-sm disabled:opacity-40"
              >
                Marcar todas como lidas
              </button>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={() => setSelected(allVisibleSelected
                    ? selected.filter((id) => !visibleItems.some((item) => item.id === id))
                    : [...new Set([...selected, ...visibleItems.map((item) => item.id)])])}
                />
                Selecionar todas as visíveis
              </label>
              <button
                type="button"
                disabled={!selected.length}
                onClick={() => {
                  if (!window.confirm(`Excluir ${selected.length} notificação(ões) selecionada(s)?`)) return;
                  void runAction(async () => {
                    await deleteNotifications(user.uid, activeProfile.id, selected);
                    setItems((current) => current.filter((item) => !selected.includes(item.id)));
                    setSelected([]);
                  }, 'Notificações selecionadas excluídas.');
                }}
                className="rounded-full border border-white/10 px-3 py-1.5 disabled:opacity-40"
              >
                Excluir selecionadas ({selected.length})
              </button>
              <button
                type="button"
                disabled={!items.length}
                onClick={() => {
                  if (!window.confirm('Excluir todo o histórico deste perfil? Esta ação não pode ser desfeita.')) return;
                  void runAction(async () => {
                    await clearNotifications(user.uid, activeProfile.id);
                    setItems([]);
                    setSelected([]);
                  }, 'Histórico de notificações limpo.');
                }}
                className="rounded-full border border-red-500/30 px-3 py-1.5 text-red-300 disabled:opacity-40"
              >
                Limpar histórico
              </button>
            </div>

            {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">{error}</p>}
            {success && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200">{success}</p>}

            {loading ? (
              <p className="rounded-2xl border border-white/10 p-8 text-gray-400">Carregando notificações...</p>
            ) : visibleItems.length === 0 ? (
              <section className="rounded-3xl border border-dashed border-white/15 p-10 text-center">
                <h2 className="text-xl font-bold">Nenhuma notificação {filter === 'all' ? '' : filter === 'read' ? 'lida' : 'não lida'}</h2>
                <p className="mt-2 text-gray-400">Novos avisos aparecerão aqui quando forem realmente gerados.</p>
              </section>
            ) : (
              <ul className="space-y-3">
                {visibleItems.map((item) => (
                  <li key={item.id} className={`rounded-2xl border p-4 sm:p-5 ${item.read ? 'border-white/[0.08] bg-white/[0.02]' : 'border-red-500/30 bg-red-500/[0.06]'}`}>
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${item.title}`}
                        checked={selected.includes(item.id)}
                        onChange={() => setSelected((current) =>
                          current.includes(item.id)
                            ? current.filter((id) => id !== item.id)
                            : [...current, item.id],
                        )}
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-bold">{item.title}</h2>
                          <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs text-gray-400">{kindLabels[item.kind]}</span>
                          {!item.read && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold">Não lida</span>}
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-gray-300">{item.message}</p>
                        <time className="mt-3 block text-xs text-gray-500" dateTime={new Date(item.createdAt).toISOString()}>
                          {new Date(item.createdAt).toLocaleString('pt-BR')}
                        </time>
                        <div className="mt-4 flex flex-wrap gap-3 text-sm">
                          {item.href && <Link to={item.href} className="font-semibold text-red-300 hover:text-red-200">Abrir conteúdo</Link>}
                          {!item.read && (
                          <button type="button" onClick={() => void runAction(async () => {
                            await markNotificationRead(user.uid, activeProfile.id, item.id);
                            setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
                          }, 'Notificação marcada como lida.')} className="text-gray-300 hover:text-white">
                              Marcar como lida
                            </button>
                          )}
                          <button type="button" onClick={() => void runAction(async () => {
                            await deleteNotification(user.uid, activeProfile.id, item.id);
                            setItems((current) => current.filter((entry) => entry.id !== item.id));
                            setSelected((current) => current.filter((id) => id !== item.id));
                          }, 'Notificação excluída.')} className="text-gray-400 hover:text-red-300">
                            Excluir
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {hasMore && (
              <button
                type="button"
                disabled={loadingMore || items.length === 0}
                onClick={() => {
                  if (!user || !activeProfile || !items.length) return;
                  setLoadingMore(true);
                  void loadOlderNotifications(user.uid, activeProfile.id, items[items.length - 1].id)
                    .then((older) => {
                      setItems((current) => {
                        const known = new Set(current.map((item) => item.id));
                        return [...current, ...older.filter((item) => !known.has(item.id))];
                      });
                      setHasMore(older.length === 100);
                    })
                    .catch((loadError: unknown) => setError(
                      loadError instanceof Error ? loadError.message : 'Não foi possível carregar notificações antigas.',
                    ))
                    .finally(() => setLoadingMore(false));
                }}
                className="mt-5 w-full rounded-xl border border-white/10 px-4 py-3 text-sm disabled:opacity-40"
              >
                {loadingMore ? 'Carregando...' : 'Carregar notificações anteriores'}
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
