import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  listAdminCatalog,
  type AdminCatalogCollection,
  type AdminCatalogItem,
} from '../../services/adminService';
import { videoService } from '../../services/videoService';
import { categoryService } from '../../services/categoryService';
import { subcategoryService } from '../../services/subcategoryService';
import { gameService } from '../../services/gameService';
import { playlistService } from '../../services/playlistService';
import { seasonService } from '../../services/seasonService';
import { episodeService } from '../../services/episodeService';

const catalogServices = {
  videos: videoService,
  categories: categoryService,
  subcategories: subcategoryService,
  games: gameService,
  playlists: playlistService,
  seasons: seasonService,
  episodes: episodeService,
};

type FieldKind = 'text' | 'url' | 'textarea' | 'number' | 'boolean' | 'select' | 'ids';

interface CatalogField {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  optional?: boolean;
  options?: 'categories' | 'subcategories' | 'games' | 'playlists' | 'seasons' | 'videos' | 'status';
}

const fieldSets: Record<AdminCatalogCollection, CatalogField[]> = {
  categories: [
    { key: 'name', label: 'Nome', kind: 'text', required: true },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'slug', label: 'Slug', kind: 'text', required: true },
    { key: 'thumbnailUrl', label: 'Miniatura HTTPS', kind: 'url' },
    { key: 'active', label: 'Ativa', kind: 'boolean' },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
  subcategories: [
    { key: 'name', label: 'Nome', kind: 'text', required: true },
    { key: 'categoryId', label: 'Categoria', kind: 'select', required: true, options: 'categories' },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'slug', label: 'Slug', kind: 'text', required: true },
    { key: 'active', label: 'Ativa', kind: 'boolean' },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
  games: [
    { key: 'name', label: 'Nome do jogo', kind: 'text', required: true },
    { key: 'categoryId', label: 'Categoria', kind: 'select', required: true, options: 'categories' },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'thumbnailUrl', label: 'Miniatura HTTPS', kind: 'url' },
    { key: 'slug', label: 'Slug', kind: 'text', required: true },
    { key: 'active', label: 'Ativo', kind: 'boolean' },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
  videos: [
    { key: 'title', label: 'Título', kind: 'text', required: true },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'thumbnailUrl', label: 'Miniatura HTTPS', kind: 'url' },
    { key: 'playbackUrl', label: 'URL YouTube', kind: 'url' },
    { key: 'categoryId', label: 'Categoria', kind: 'select', required: true, options: 'categories' },
    { key: 'subcategoryId', label: 'Subcategoria', kind: 'select', optional: true, options: 'subcategories' },
    { key: 'gameId', label: 'Jogo', kind: 'select', optional: true, options: 'games' },
    { key: 'playlistIds', label: 'IDs de playlists (separados por vírgula)', kind: 'ids' },
    { key: 'duration', label: 'Duração (ex.: 12:34)', kind: 'text' },
    { key: 'order', label: 'Ordem', kind: 'number' },
    { key: 'status', label: 'Estado', kind: 'select', required: true, options: 'status' },
  ],
  playlists: [
    { key: 'title', label: 'Título', kind: 'text', required: true },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'thumbnailUrl', label: 'Miniatura HTTPS', kind: 'url' },
    { key: 'categoryId', label: 'Categoria', kind: 'select', required: true, options: 'categories' },
    { key: 'subcategoryId', label: 'Subcategoria', kind: 'select', optional: true, options: 'subcategories' },
    { key: 'gameId', label: 'Jogo', kind: 'select', optional: true, options: 'games' },
    { key: 'videoIds', label: 'IDs de vídeos na ordem (separados por vírgula)', kind: 'ids' },
    { key: 'status', label: 'Estado', kind: 'select', required: true, options: 'status' },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
  seasons: [
    { key: 'playlistId', label: 'Playlist', kind: 'select', required: true, options: 'playlists' },
    { key: 'title', label: 'Título', kind: 'text', required: true },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'seasonNumber', label: 'Número da temporada', kind: 'number', required: true },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
  episodes: [
    { key: 'playlistId', label: 'Playlist', kind: 'select', required: true, options: 'playlists' },
    { key: 'seasonId', label: 'Temporada', kind: 'select', required: true, options: 'seasons' },
    { key: 'videoId', label: 'Vídeo existente', kind: 'select', required: true, options: 'videos' },
    { key: 'episodeNumber', label: 'Número do episódio', kind: 'number', required: true },
    { key: 'title', label: 'Título do episódio', kind: 'text', required: true },
    { key: 'description', label: 'Descrição', kind: 'textarea' },
    { key: 'order', label: 'Ordem', kind: 'number' },
  ],
};

const collectionLabels: Record<AdminCatalogCollection, string> = {
  videos: 'Vídeos',
  categories: 'Categorias',
  subcategories: 'Subcategorias',
  games: 'Jogos',
  playlists: 'Playlists',
  seasons: 'Temporadas',
  episodes: 'Episódios',
};

const statusOptions = [
  { id: 'draft', label: 'Rascunho' },
  { id: 'published', label: 'Publicado' },
  { id: 'unpublished', label: 'Despublicado' },
  { id: 'archived', label: 'Arquivado' },
];

function slugify(value: string) {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function getItemLabel(item: AdminCatalogItem) {
  const label = typeof item.title === 'string' ? item.title : item.name;
  return typeof label === 'string' && label ? label : item.id;
}

function valueToString(value: unknown): string {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string').join(', ');
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return String(value);
  return '';
}

function createForm(item?: AdminCatalogItem): Record<string, string> {
  const defaults: Record<string, string> = { order: '0' };
  if (!item) {
    defaults.active = 'true';
    defaults.status = 'draft';
    defaults.seasonNumber = '1';
    defaults.episodeNumber = '1';
    return defaults;
  }
  for (const field of Object.values(fieldSets).flat()) {
    if (item[field.key] !== undefined) defaults[field.key] = valueToString(item[field.key]);
  }
  return defaults;
}

function newStableId() {
  return globalThis.crypto.randomUUID();
}

export default function CatalogManager({ collection }: { collection: AdminCatalogCollection }) {
  const [items, setItems] = useState<AdminCatalogItem[]>([]);
  const [lookups, setLookups] = useState<Record<string, AdminCatalogItem[]>>({});
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [gameFilter, setGameFilter] = useState('');
  const [playlistFilter, setPlaylistFilter] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async (pageToken?: string) => {
    setBusy(true);
    setError('');
    try {
      const collections: AdminCatalogCollection[] = [
        'categories', 'subcategories', 'games', 'playlists', 'seasons', 'videos',
      ];
      const [current, ...lookupResults] = await Promise.all([
        catalogServices[collection].list(pageToken),
        ...collections.map((name) => listAdminCatalog({ collection: name })),
      ]);
      setItems((previous) => pageToken ? [...previous, ...current.items] : current.items);
      setNextPageToken(current.nextPageToken);
      setLookups(Object.fromEntries(collections.map((name, index) => [name, lookupResults[index].items])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar o catálogo administrativo.');
    } finally {
      setBusy(false);
    }
  }, [collection]);

  useEffect(() => {
    setItems([]);
    setNextPageToken(null);
    setEditingId(null);
    setForm({});
    void load();
  }, [load]);

  const fields = fieldSets[collection];
  const filteredItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const matchesTerm = !term || `${getItemLabel(item)} ${item.id}`.toLocaleLowerCase().includes(term);
      const matchesCategory = !categoryFilter || item.categoryId === categoryFilter;
      const matchesGame = !gameFilter || item.gameId === gameFilter;
      const playlistIds = Array.isArray(item.playlistIds) ? item.playlistIds : [];
      const videoIds = Array.isArray(item.videoIds) ? item.videoIds : [];
      const matchesPlaylist = !playlistFilter
        || playlistIds.includes(playlistFilter)
        || videoIds.some((videoId) => lookups.playlists?.some((playlist) =>
          playlist.id === playlistFilter
          && Array.isArray(playlist.videoIds)
          && playlist.videoIds.includes(videoId),
        ));
      return matchesTerm && matchesCategory && matchesGame && matchesPlaylist;
    });
  }, [items, search, categoryFilter, gameFilter, playlistFilter, lookups.playlists]);

  const optionsFor = (field: CatalogField) => {
    if (field.options === 'status') return statusOptions;
    const source = field.options ? lookups[field.options] || [] : [];
    return source.map((item) => ({ id: item.id, label: getItemLabel(item) }));
  };

  const updateForm = (key: string, value: string) => {
    setForm((current) => {
      const updated = { ...current, [key]: value };
      if (key === 'name' && fields.some((field) => field.key === 'slug') && !editingId) {
        updated.slug = slugify(value);
      }
      return updated;
    });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    const id = editingId || newStableId();
    const data: Record<string, unknown> = {};
    for (const field of fields) {
      const value = form[field.key] ?? '';
      if (field.kind === 'boolean') data[field.key] = value === 'true';
      else if (field.kind === 'number') data[field.key] = Number(value || 0);
      else if (field.kind === 'ids') {
        data[field.key] = value.split(/[,\s]+/).map((part) => part.trim()).filter(Boolean);
      } else if (field.optional && !value) {
        continue;
      } else {
        data[field.key] = value.trim();
      }
    }
    setBusy(true);
    try {
      await catalogServices[collection].save(id, data);
      setSuccess(`${collectionLabels[collection]} salvo(s) no Firestore.`);
      setEditingId(null);
      setForm({});
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o registro.');
    } finally {
      setBusy(false);
    }
  };

  const edit = (item: AdminCatalogItem) => {
    setEditingId(item.id);
    setForm(createForm(item));
    setError('');
    setSuccess('');
  };

  const remove = async (item: AdminCatalogItem) => {
    if (!window.confirm(`Excluir "${getItemLabel(item)}"? O backend bloqueará a exclusão se houver dependências.`)) return;
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await catalogServices[collection].remove(item.id);
      setSuccess('Registro excluído.');
      await load();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o registro.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
      {success && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{success}</p>}

      <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-black/10 p-4 sm:p-5">
        <h3 className="mb-4 text-lg font-bold">{editingId ? `Editar ${collectionLabels[collection]}` : `Novo registro: ${collectionLabels[collection]}`}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.key} className={`block text-sm text-gray-300 ${field.kind === 'textarea' ? 'sm:col-span-2' : ''}`}>
              <span className="mb-1.5 block">{field.label}</span>
              {field.kind === 'boolean' ? (
                <input
                  type="checkbox"
                  checked={(form[field.key] ?? 'true') === 'true'}
                  onChange={(event) => updateForm(field.key, String(event.target.checked))}
                  className="h-5 w-5 accent-red-600"
                />
              ) : field.kind === 'select' ? (
                <select
                  value={form[field.key] ?? ''}
                  required={field.required}
                  onChange={(event) => updateForm(field.key, event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#111114] px-3 py-2.5 text-white"
                >
                  <option value="">{field.optional ? 'Nenhum' : 'Selecione'}</option>
                  {optionsFor(field).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
              ) : field.kind === 'textarea' ? (
                <textarea
                  value={form[field.key] ?? ''}
                  onChange={(event) => updateForm(field.key, event.target.value)}
                  maxLength={5000}
                  rows={3}
                  className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-white"
                />
              ) : (
                <input
                  type={field.kind === 'number' ? 'number' : 'text'}
                  value={form[field.key] ?? ''}
                  required={field.required}
                  min={field.kind === 'number' ? 0 : undefined}
                  onChange={(event) => updateForm(field.key, event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-white"
                />
              )}
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="rounded-full bg-red-600 px-5 py-2.5 font-semibold disabled:opacity-50">
            {busy ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar'}
          </button>
          {editingId && <button type="button" onClick={() => { setEditingId(null); setForm({}); }} className="rounded-full border border-white/10 px-5 py-2.5">Cancelar</button>}
        </div>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Pesquisar ${collectionLabels[collection].toLowerCase()}`} className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-gray-500" />
        {collection === 'videos' && (
          <div className="grid gap-3 sm:grid-cols-3">
            <select aria-label="Filtrar por categoria" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#111114] px-3 py-2 text-sm">
              <option value="">Todas as categorias</option>
              {(lookups.categories || []).map((item) => <option key={item.id} value={item.id}>{getItemLabel(item)}</option>)}
            </select>
            <select aria-label="Filtrar por jogo" value={gameFilter} onChange={(event) => setGameFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#111114] px-3 py-2 text-sm">
              <option value="">Todos os jogos</option>
              {(lookups.games || []).map((item) => <option key={item.id} value={item.id}>{getItemLabel(item)}</option>)}
            </select>
            <select aria-label="Filtrar por playlist" value={playlistFilter} onChange={(event) => setPlaylistFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#111114] px-3 py-2 text-sm">
              <option value="">Todas as playlists</option>
              {(lookups.playlists || []).map((item) => <option key={item.id} value={item.id}>{getItemLabel(item)}</option>)}
            </select>
          </div>
        )}
      </div>

      {busy && items.length === 0 ? (
        <p className="rounded-xl border border-white/10 p-6 text-gray-400">Carregando registros...</p>
      ) : filteredItems.length ? (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 p-4">
              <div className="min-w-0">
                <h4 className="break-words font-semibold">{getItemLabel(item)}</h4>
                <p className="mt-1 break-all text-xs text-gray-500">ID: {item.id}{typeof item.status === 'string' ? ` · ${item.status}` : ''}{typeof item.active === 'boolean' ? ` · ${item.active ? 'ativo' : 'inativo'}` : ''}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => edit(item)} className="rounded-full border border-white/10 px-4 py-2 text-sm">Editar</button>
                <button type="button" onClick={() => void remove(item)} disabled={busy} className="rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300 disabled:opacity-50">Excluir</button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-white/15 p-6 text-gray-400">Nenhum registro corresponde à pesquisa.</p>
      )}
      {nextPageToken && <button type="button" onClick={() => void load(nextPageToken)} disabled={busy} className="rounded-full border border-white/10 px-5 py-2.5 text-sm disabled:opacity-50">Carregar próxima página</button>}
    </div>
  );
}
