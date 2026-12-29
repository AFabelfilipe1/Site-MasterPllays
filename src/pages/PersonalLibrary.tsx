import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import { useCatalog } from '../hooks/useCatalog';
import type { Collection, PlaybackHistoryItem } from '../types';
import {
  clearHistory,
  listCollections,
  listFavorites,
  listHistory,
  removeCollection,
  removeHistoryItem,
  saveCollection,
  setFavorite,
} from '../services/profileService';

const createId = () =>
  `collection-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function PersonalLibrary() {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const { activeProfile, loading: profilesLoading } = useProfiles();
  const { videos, getVideosByIds, loading: catalogLoading } = useCatalog();
  const [tab, setTab] = useState<'favoritos' | 'colecoes' | 'historico'>(
    location.pathname === '/colecoes'
      ? 'colecoes'
      : location.pathname === '/historico'
        ? 'historico'
        : 'favoritos',
  );
  const [favorites, setFavorites] = useState<string[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [history, setHistory] = useState<PlaybackHistoryItem[]>([]);
  const [resolvedVideos, setResolvedVideos] = useState<Awaited<ReturnType<typeof getVideosByIds>>>([]);
  const [loading, setLoading] = useState(true);
  const [libraryError, setLibraryError] = useState('');
  const [message, setMessage] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [collectionDescription, setCollectionDescription] = useState('');
  const [editingCollection, setEditingCollection] = useState<Collection | null>(
    null,
  );
  const [selectedCollectionVideoIds, setSelectedCollectionVideoIds] =
    useState<string[]>([]);
  const [collectionFormOpen, setCollectionFormOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user || !activeProfile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLibraryError('');
    try {
      const [nextFavorites, nextCollections, nextHistory] =
        await Promise.all([
          listFavorites(user.uid, activeProfile.id),
          listCollections(user.uid, activeProfile.id),
          listHistory(user.uid, activeProfile.id),
        ]);
      setFavorites(nextFavorites);
      setCollections(nextCollections);
      setHistory(
        [...nextHistory].sort((left, right) => right.updatedAt - left.updatedAt),
      );
      if (!catalogLoading) {
        const ids = [
          ...nextFavorites,
          ...nextHistory.map((item) => item.videoId),
          ...nextCollections.flatMap((item) => item.videoIds),
        ];
        setResolvedVideos(await getVideosByIds(ids));
      } else {
        setResolvedVideos([]);
      }
    } catch (loadError) {
      setLibraryError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar a biblioteca pessoal.');
    } finally {
      setLoading(false);
    }
  }, [user, activeProfile, catalogLoading, getVideosByIds]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setTab(
      location.pathname === '/colecoes'
        ? 'colecoes'
        : location.pathname === '/historico'
          ? 'historico'
          : 'favoritos',
    );
  }, [location.pathname]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const favoriteVideos = resolvedVideos.filter((video) =>
    favorites.includes(video.id),
  );

  const openCollectionEditor = (collection?: Collection) => {
    setCollectionFormOpen(true);
    setEditingCollection(collection ?? null);
    setCollectionName(collection?.name ?? '');
    setCollectionDescription(collection?.description ?? '');
    setSelectedCollectionVideoIds(collection?.videoIds ?? []);
  };

  const saveCollectionForm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !activeProfile) return;
    const cleanName = collectionName.trim();
    if (!cleanName) {
      setMessage('Informe o nome da coleção.');
      return;
    }
    const now = Date.now();
    const item: Collection = {
      id: editingCollection?.id ?? createId(),
      name: cleanName.slice(0, 80),
      description: collectionDescription.trim().slice(0, 300),
      videoIds: selectedCollectionVideoIds.filter((videoId) =>
        videos.some((video) => video.id === videoId),
      ),
      createdAt: editingCollection?.createdAt ?? now,
      updatedAt: now,
    };
    await saveCollection(user.uid, activeProfile.id, item);
    await load();
    setCollectionFormOpen(false);
    setEditingCollection(null);
    setCollectionName('');
    setCollectionDescription('');
    setSelectedCollectionVideoIds([]);
    setMessage(editingCollection ? 'Coleção atualizada.' : 'Coleção criada.');
  };

  const toggleFavorite = async (videoId: string) => {
    if (!user || !activeProfile) return;
    const isFavorite = favorites.includes(videoId);
    await setFavorite(user.uid, activeProfile.id, videoId, !isFavorite);
    await load();
  };

  if (profilesLoading) return null;
  if (!activeProfile) {
    return (
      <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white">
        <div className="mx-auto max-w-3xl rounded-3xl border border-white/[0.08] bg-white/[0.03] p-8 text-center">
          <h1 className="text-2xl font-bold">Selecione um perfil</h1>
          <p className="mt-3 text-gray-400">
            Favoritos, coleções e histórico ficam separados por perfil.
          </p>
          <Link
            to="/profiles"
            className="mt-6 inline-flex rounded-full bg-red-600 px-5 py-3 font-semibold"
          >
            Gerenciar perfis
          </Link>
        </div>
      </main>
    );
  }

  function EmptyState({
    title,
    description,
  }: {
    title: string;
    description: string;
  }) {
    return (
      <section className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-2 text-gray-400">{description}</p>
      </section>
    );
  }

  function CollectionForm({
    name,
    description,
    selectedVideoIds,
    editing,
    onName,
    onDescription,
    onVideoIds,
    onSubmit,
    onCancel,
  }: {
    name: string;
    description: string;
    selectedVideoIds: string[];
    editing: boolean;
    onName: (value: string) => void;
    onDescription: (value: string) => void;
    onVideoIds: (value: string[]) => void;
    onSubmit: (event: React.FormEvent) => void;
    onCancel: () => void;
  }) {
    return (
      <form
        onSubmit={onSubmit}
        className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6"
      >
        <h2 className="mb-5 text-xl font-bold">
          {editing ? 'Editar coleção' : 'Nova coleção'}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-2 block text-sm text-gray-300">Nome</span>
            <input
              value={name}
              onChange={(event) => onName(event.target.value)}
              maxLength={80}
              required
              className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3"
            />
          </label>
          <label>
            <span className="mb-2 block text-sm text-gray-300">Descrição</span>
            <input
              value={description}
              onChange={(event) => onDescription(event.target.value)}
              maxLength={300}
              className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3"
            />
          </label>
        </div>
        <fieldset className="mt-5">
          <legend className="mb-3 text-sm text-gray-300">Vídeos da coleção</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => {
              const checked = selectedVideoIds.includes(video.id);
              return (
                <label
                  key={video.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => {
                      onVideoIds(
                        event.target.checked
                          ? [...selectedVideoIds, video.id]
                          : selectedVideoIds.filter((id) => id !== video.id),
                      );
                    }}
                    className="accent-red-600"
                  />
                  <span className="line-clamp-2">{video.title}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="mt-5 flex gap-3">
          <button
            type="submit"
            className="rounded-full bg-red-600 px-5 py-2.5 font-semibold"
          >
            Salvar coleção
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-white/10 px-5 py-2.5"
          >
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  function HistorySection({
    history,
    onRemove,
    onClear,
  }: {
    history: PlaybackHistoryItem[];
    onRemove: (videoId: string) => Promise<void>;
    onClear: () => Promise<void>;
  }) {
    const items = history
      .map((item) => ({
        item,
        video: resolvedVideos.find((video) => video.id === item.videoId),
      }))
      .filter(
        (
          entry,
        ): entry is {
          item: PlaybackHistoryItem;
          video: (typeof resolvedVideos)[number];
        } => Boolean(entry.video),
      );

    if (!items.length) {
      return (
        <EmptyState
          title="Nenhum vídeo no histórico"
          description="Os vídeos reproduzidos neste perfil aparecerão aqui."
        />
      );
    }

    return (
      <div>
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => void onClear()}
            className="rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300"
          >
            Limpar histórico
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ item, video }) => (
            <article
              key={item.videoId}
              className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]"
            >
              <Link to={`/video/${video.id}?position=${Math.floor(item.positionSeconds)}&restart=${item.completed ? '1' : '0'}`}>
                <img
                  src={video.thumbnail}
                  alt=""
                  className="aspect-video w-full object-cover"
                  loading="lazy"
                />
                <div className="p-4">
                  <h2 className="font-bold">{video.title}</h2>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-red-600"
                      style={{
                        width: `${Math.max(0, Math.min(100, item.progressPercent))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    {item.completed
                      ? 'Concluído'
                      : `${Math.round(item.progressPercent)}% assistido`}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => void onRemove(item.videoId)}
                className="m-4 rounded-full border border-white/10 px-4 py-2 text-sm"
              >
                Remover
              </button>
            </article>
          ))}
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-red-400">
              {activeProfile.name}
            </p>
            <h1 className="text-3xl font-black sm:text-4xl">Minha biblioteca</h1>
          </div>
          <Link
            to="/profiles"
            className="rounded-full border border-white/10 px-4 py-2 text-sm"
          >
            Trocar perfil
          </Link>
        </header>

        {message && (
          <p role="status" className="mb-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            {message}
          </p>
        )}
        {libraryError && <p role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{libraryError}</p>}

        <nav className="mb-6 flex flex-wrap gap-2" aria-label="Biblioteca pessoal">
          {([
            ['favoritos', 'Favoritos'],
            ['colecoes', 'Coleções'],
            ['historico', 'Histórico'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-current={tab === value ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                tab === value
                  ? 'bg-red-600 text-white'
                  : 'border border-white/10 text-gray-300'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {loading || catalogLoading ? (
          <p className="rounded-2xl border border-white/[0.08] p-8 text-gray-400">
            Carregando...
          </p>
        ) : (
          <>
            {tab === 'favoritos' && (
              favoriteVideos.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {favoriteVideos.map((video) => (
                    <article
                      key={video.id}
                      className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]"
                    >
                      <Link to={`/video/${video.id}`}>
                        <img
                          src={video.thumbnail}
                          alt=""
                          className="aspect-video w-full object-cover"
                          loading="lazy"
                        />
                        <h2 className="px-4 pt-4 font-bold">{video.title}</h2>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleFavorite(video.id)}
                        className="m-4 rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300"
                      >
                        Remover dos favoritos
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="Nenhum favorito"
                  description="Favoritos adicionados neste perfil aparecerão aqui."
                />
              )
            )}

            {tab === 'colecoes' && (
              <div className="space-y-6">
                <button
                  type="button"
                  onClick={() => openCollectionEditor()}
                  className="rounded-full bg-red-600 px-5 py-3 font-semibold"
                >
                  Nova coleção
                </button>

                {collectionFormOpen ? (
                  <CollectionForm
                    name={collectionName}
                    description={collectionDescription}
                    selectedVideoIds={selectedCollectionVideoIds}
                    editing={Boolean(editingCollection)}
                    onName={setCollectionName}
                    onDescription={setCollectionDescription}
                    onVideoIds={setSelectedCollectionVideoIds}
                    onSubmit={saveCollectionForm}
                    onCancel={() => {
                      setCollectionFormOpen(false);
                      setEditingCollection(null);
                      setCollectionName('');
                      setCollectionDescription('');
                      setSelectedCollectionVideoIds([]);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => openCollectionEditor()}
                    className="sr-only"
                  >
                    Abrir formulário
                  </button>
                )}

                {collections.length ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {collections.map((collection) => (
                      <article
                        key={collection.id}
                        className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5"
                      >
                        <h2 className="text-xl font-bold">{collection.name}</h2>
                        {collection.description && (
                          <p className="mt-2 text-sm text-gray-400">
                            {collection.description}
                          </p>
                        )}
                        <p className="mt-3 text-sm text-gray-500">
                          {collection.videoIds.length} vídeo(s)
                        </p>
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => openCollectionEditor(collection)}
                            className="rounded-full border border-white/10 px-4 py-2 text-sm"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Excluir a coleção ${collection.name}?`) || !user || !activeProfile) return;
                              await removeCollection(user.uid, activeProfile.id, collection.id);
                              await load();
                              setMessage('Coleção excluída.');
                            }}
                            className="rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300"
                          >
                            Excluir
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Nenhuma coleção"
                    description="Crie coleções para organizar seus vídeos."
                  />
                )}
              </div>
            )}

            {tab === 'historico' && (
              <HistorySection
                history={history}
                onRemove={async (videoId) => {
                  if (!user || !activeProfile) return;
                  await removeHistoryItem(user.uid, activeProfile.id, videoId);
                  await load();
                }}
                onClear={async () => {
                  if (!window.confirm('Limpar todo o histórico deste perfil?') || !user || !activeProfile) return;
                  await clearHistory(user.uid, activeProfile.id);
                  await load();
                  setMessage('Histórico limpo.');
                }}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
