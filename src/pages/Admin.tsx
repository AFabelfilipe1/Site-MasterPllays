import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import {
  getAdminSummary,
  listAdminComments,
  listAdminReports,
  listAdminShortContent,
  listAdminUsers,
  listLiveAuthorizations,
  moderateAdminComment,
  publishAdminAnnouncement,
  resolveAdminReport,
  reviewLiveAuthorization,
  setAdminShortContentStatus,
  type AdminComment,
  type AdminLiveAuthorization,
  type AdminMetric,
  type AdminReport,
  type AdminShortContent,
  type AdminSummary,
  type AdminUser,
} from '../services/adminService';
import { useAuth } from '../hooks/useAuth';
import CatalogManager from './admin/CatalogManager';

const sections = [
  ['overview', 'Visão geral'],
  ['users', 'Usuários'],
  ['profiles', 'Perfis'],
  ['videos', 'Vídeos'],
  ['categories', 'Categorias'],
  ['subcategories', 'Subcategorias'],
  ['games', 'Jogos'],
  ['playlists', 'Playlists'],
  ['episodes', 'Temporadas e episódios'],
  ['clips', 'Clipes'],
  ['stories', 'Stories'],
  ['lives', 'Lives'],
  ['authorizations', 'Solicitações de autorização'],
  ['reports', 'Denúncias'],
  ['comments', 'Comentários'],
  ['notifications', 'Notificações'],
  ['statistics', 'Estatísticas'],
  ['settings', 'Configurações administrativas'],
] as const;

type SectionId = (typeof sections)[number][0];
type AdminAccess = 'checking' | 'allowed' | 'denied';

const unavailableSections: Partial<Record<SectionId, string>> = {
  lives: 'Os canais exibidos são do Firestore, mas o estado de transmissão depende da API oficial da Twitch e de credenciais mantidas em backend, ainda não configuradas.',
  settings: 'A concessão inicial de admin exige operador confiável com Firebase Admin SDK. Não existe função cliente para promover usuários.',
};

function isAdminSection(value: string | null): value is SectionId {
  return sections.some(([id]) => id === value);
}

function formatDate(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return 'Não disponível';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? 'Não disponível' : date.toLocaleString('pt-BR');
}

function MetricCard({ title, metric }: { title: string; metric: AdminMetric | undefined }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <p className="text-sm text-gray-400">{title}</p>
      <p className="mt-3 text-3xl font-black">
        {metric?.available && metric.value !== null
          ? metric.value.toLocaleString('pt-BR')
          : '—'}
      </p>
      {!metric?.available && (
        <p className="mt-2 text-xs text-gray-500">{metric?.reason || 'Ainda não disponível'}</p>
      )}
    </article>
  );
}

function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get('sec');
  const section: SectionId = isAdminSection(requestedSection) ? requestedSection : 'overview';
  const [access, setAccess] = useState<AdminAccess>('checking');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [authorizations, setAuthorizations] = useState<AdminLiveAuthorization[]>([]);
  const [content, setContent] = useState<AdminShortContent[]>([]);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [search, setSearch] = useState('');
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [audience, setAudience] = useState<'all' | 'selected'>('all');
  const [recipientIds, setRecipientIds] = useState('');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    if (authLoading) return;
    if (!user) {
      setAccess('denied');
      setLoading(false);
      return;
    }
    setAccess('checking');
    setAuthUser(user);
    setLoading(true);
    void user.getIdTokenResult(true)
      .then((token) => {
        if (!active) return;
        setAccess(token.claims.admin === true ? 'allowed' : 'denied');
      })
      .catch((claimError: unknown) => {
        if (!active) return;
        setAccess('denied');
        setError(claimError instanceof Error ? claimError.message : 'Não foi possível verificar a autorização.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [authLoading, user]);

  const loadSection = useCallback(async (pageToken?: string) => {
    if (access !== 'allowed') return;
    setLoading(true);
    setError('');
    try {
      if (section === 'overview' || section === 'statistics') {
        setSummary(await getAdminSummary({}));
      } else if (section === 'users' || section === 'profiles') {
        const result = await listAdminUsers({ pageToken });
        setUsers(result.users);
        setNextPageToken(result.nextPageToken);
      } else if (section === 'reports') {
        setReports((await listAdminReports({})).reports);
      } else if (section === 'authorizations') {
        setAuthorizations((await listLiveAuthorizations({})).authorizations);
      } else if (section === 'clips' || section === 'stories') {
        setContent((await listAdminShortContent({ kind: section === 'clips' ? 'clip' : 'story' })).items);
      } else if (section === 'comments') {
        setComments((await listAdminComments({})).comments);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'O backend administrativo não respondeu.');
    } finally {
      setLoading(false);
    }
  }, [access, section]);

  useEffect(() => {
    if (access === 'allowed') void loadSection();
  }, [access, loadSection]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return users;
    return users.filter((item) =>
      [item.email, item.displayName, item.uid]
        .some((value) => value?.toLocaleLowerCase().includes(term)),
    );
  }, [users, search]);

  const filteredContent = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return term
      ? content.filter((item) => `${item.title} ${item.creatorName} ${item.creatorId}`.toLocaleLowerCase().includes(term))
      : content;
  }, [content, search]);

  const perform = async <T,>(
    operation: () => Promise<T>,
    message: string | ((result: T) => string),
  ) => {
    setError('');
    setSuccess('');
    try {
      const result = await operation();
      setSuccess(typeof message === 'function' ? message(result) : message);
      await loadSection();
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : 'A operação falhou.');
    }
  };

  if (authLoading || access === 'checking') {
    return <main className="min-h-screen bg-[#09090b] px-4 pt-32 text-white">Verificando acesso administrativo...</main>;
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (access === 'denied') {
    return (
      <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-32 text-center text-white">
        <h1 className="text-3xl font-black">Acesso administrativo restrito</h1>
        <p className="mx-auto mt-3 max-w-xl text-gray-400">
          Esta conta não possui a Custom Claim <code>admin: true</code>. A permissão não pode ser concedida pelo navegador.
        </p>
        {error && <p role="alert" className="mx-auto mt-4 max-w-xl text-sm text-red-300">{error}</p>}
        <Link to="/" className="mt-6 inline-block rounded-full border border-white/10 px-5 py-3">Voltar ao site</Link>
      </main>
    );
  }

  const activeSectionTitle = sections.find(([id]) => id === section)?.[1];
  const metrics = summary?.metrics;

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[90rem]">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-red-400">Área restrita • operações verificadas no backend</p>
            <h1 className="text-3xl font-black sm:text-4xl">Painel administrativo</h1>
            <p className="mt-2 text-sm text-gray-400">{authUser?.email || authUser?.uid}</p>
          </div>
          <Link to="/" className="rounded-full border border-white/10 px-4 py-2 text-sm">Voltar ao site</Link>
        </header>

        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <nav aria-label="Seções administrativas" className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:overflow-visible">
            {sections.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSearch('');
                  setSuccess('');
                  setSearchParams({ sec: id });
                }}
                aria-current={section === id ? 'page' : undefined}
                className={`shrink-0 rounded-xl px-4 py-2.5 text-left text-sm transition lg:block lg:w-full ${section === id ? 'bg-red-600 font-semibold text-white' : 'border border-white/10 bg-white/[0.02] text-gray-300 hover:bg-white/[0.06]'}`}
              >
                {label}
              </button>
            ))}
          </nav>

          <section className="min-w-0 rounded-3xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{activeSectionTitle}</h2>
              <button type="button" onClick={() => void loadSection()} className="rounded-full border border-white/10 px-4 py-2 text-sm hover:bg-white/5">
                Atualizar
              </button>
            </div>
            {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
            {success && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{success}</p>}
            {loading ? (
              <p className="rounded-xl border border-white/10 p-6 text-gray-400">Carregando dados protegidos...</p>
            ) : (
              <>
                {(section === 'overview' || section === 'statistics') && (
                  metrics ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {[
                        ['Usuários cadastrados', 'users'],
                        ['Perfis', 'profiles'],
                        ['Vídeos publicados', 'videos'],
                        ['Playlists', 'playlists'],
                        ['Clipes publicados', 'clips'],
                        ['Stories publicados', 'stories'],
                        ['Canais Twitch', 'twitchChannels'],
                        ['Ao vivo', 'liveNow'],
                        ['Denúncias pendentes', 'pendingReports'],
                        ['Autorizações pendentes', 'pendingLiveAuthorizations'],
                        ['Notificações geradas', 'notifications'],
                      ].map(([label, key]) => (
                        <MetricCard key={key} title={label} metric={metrics[key]} />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-white/15 p-6 text-gray-400">Estatísticas indisponíveis. Configure e publique as Cloud Functions administrativas.</p>
                  )
                )}

                {(section === 'users' || section === 'profiles') && (
                  <>
                    <label className="mb-4 block">
                      <span className="sr-only">Pesquisar usuários</span>
                      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar por nome, e-mail ou UID" className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-gray-500" />
                    </label>
                    {filteredUsers.length === 0 ? <p className="rounded-xl border border-white/10 p-6 text-gray-400">Nenhum usuário nesta página.</p> : (
                      <div className="space-y-3">
                        {filteredUsers.map((item) => (
                          <article key={item.uid} className="rounded-2xl border border-white/10 p-4">
                            <div className="flex flex-wrap justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="break-all font-semibold">{item.displayName || item.email || 'Conta sem nome público'}</h3>
                                <p className="mt-1 break-all text-sm text-gray-400">{item.email || item.uid}</p>
                                <p className="mt-1 text-xs text-gray-500">Cadastro: {item.createdAt ? formatDate(item.createdAt) : 'Não disponível'} • Conta: {item.disabled ? 'desativada' : 'ativa'}</p>
                              </div>
                              <div className="flex flex-wrap gap-2 text-xs">
                                <span className="h-fit rounded-full border border-white/10 px-3 py-1">{item.profileCount} perfil(is)</span>
                                <span className="h-fit rounded-full border border-white/10 px-3 py-1">Admin: {item.admin ? 'sim' : 'não'}</span>
                                <span className="h-fit rounded-full border border-white/10 px-3 py-1">Gerente Live: {item.liveManager ? 'sim' : 'não'}</span>
                              </div>
                            </div>
                            {item.profiles.length > 0 && (
                              <ul className="mt-3 flex flex-wrap gap-2 border-t border-white/[0.08] pt-3">
                                {item.profiles.map((profile) => <li key={profile.id} className="rounded-xl bg-white/[0.04] px-3 py-2 text-sm">{profile.name || profile.id} <span className="text-xs text-gray-500">· {profile.ageClassification || 'classificação indisponível'}</span></li>)}
                              </ul>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    {nextPageToken && <button type="button" onClick={() => void loadSection(nextPageToken)} className="mt-4 rounded-full border border-white/10 px-4 py-2">Próxima página</button>}
                    <p className="mt-4 text-xs text-gray-500">Exclusão de contas não está habilitada: requer um fluxo de remoção com Firebase Admin SDK e tratamento explícito de dados associados.</p>
                  </>
                )}

                {section === 'reports' && (
                  reports.length ? (
                    <div className="space-y-3">
                      {reports.map((report) => (
                        <article key={report.id} className="rounded-2xl border border-white/10 p-4">
                          <div className="flex flex-wrap justify-between gap-2">
                            <h3 className="font-semibold">{report.targetType} · {report.targetId || 'conteúdo indisponível'}</h3>
                            <span className="text-xs text-gray-400">{report.status} · {formatDate(report.createdAt)}</span>
                          </div>
                          <p className="mt-2 text-sm text-gray-300">{report.reason}</p>
                          <label className="mt-3 block text-sm text-gray-400">
                            Observação administrativa
                            <textarea value={reportNotes[report.id] ?? report.adminNote} onChange={(event) => setReportNotes((current) => ({ ...current, [report.id]: event.target.value }))} maxLength={1000} className="mt-1 min-h-20 w-full rounded-xl border border-white/10 bg-black/20 p-3 text-white" />
                          </label>
                          {report.status === 'pending' && (
                            <div className="mt-3 flex gap-2">
                              <button type="button" onClick={() => void perform(() => resolveAdminReport({ reportId: report.id, status: 'accepted', adminNote: reportNotes[report.id] ?? '' }), (result) => `Denúncia aceita. Foram criadas notificações privadas em ${result.reporterNotifiedProfiles} perfil(is).`)} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold">Aceitar denúncia</button>
                              <button type="button" onClick={() => void perform(() => resolveAdminReport({ reportId: report.id, status: 'rejected', adminNote: reportNotes[report.id] ?? '' }), (result) => `Denúncia rejeitada. Foram criadas notificações privadas em ${result.reporterNotifiedProfiles} perfil(is).`)} className="rounded-full border border-white/10 px-4 py-2 text-sm">Rejeitar</button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : <p className="rounded-xl border border-white/10 p-6 text-gray-400">Nenhuma denúncia foi retornada.</p>
                )}

                {section === 'authorizations' && (
                  authorizations.length ? (
                    <div className="space-y-3">
                      {authorizations.map((item) => (
                        <article key={item.id} className="rounded-2xl border border-white/10 p-4">
                          <p className="break-all font-semibold">Conta: {item.userId}</p>
                          <p className="mt-1 text-sm text-gray-400">Estado: {item.status} · Pedido: {formatDate(item.requestedAt)} · Canal: {item.channelId || 'ainda não informado'}</p>
                          {item.status === 'pending' && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button type="button" onClick={() => {
                                const channelId = window.prompt('Informe o identificador oficial do canal Twitch:');
                                if (channelId?.trim()) void perform(() => reviewLiveAuthorization({ userId: item.userId, status: 'approved', channelId: channelId.trim() }), 'Autorização aprovada e Custom Claim atualizada. A conta autorizada precisará renovar o token antes de gerenciar o canal.');
                              }} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold">Aprovar com canal</button>
                              <button type="button" onClick={() => {
                                if (window.confirm('Rejeitar esta solicitação?')) void perform(() => reviewLiveAuthorization({ userId: item.userId, status: 'rejected' }), 'Solicitação rejeitada.');
                              }} className="rounded-full border border-white/10 px-4 py-2 text-sm">Rejeitar</button>
                            </div>
                          )}
                          {item.status === 'approved' && <button type="button" onClick={() => {
                            if (window.confirm('Revogar o acesso de gerenciamento de Lives desta conta?')) void perform(() => reviewLiveAuthorization({ userId: item.userId, status: 'revoked' }), 'Autorização revogada e tokens de atualização revogados. As regras já bloqueiam operações pela autorização desativada.');
                          }} className="mt-3 rounded-full border border-red-500/30 px-4 py-2 text-sm text-red-300">Revogar autorização</button>}
                        </article>
                      ))}
                    </div>
                  ) : <p className="rounded-xl border border-white/10 p-6 text-gray-400">Nenhuma solicitação foi retornada.</p>
                )}

                {(section === 'clips' || section === 'stories') && (
                  <>
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar título ou autor" className="mb-4 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-gray-500" />
                    {filteredContent.length ? <div className="space-y-3">{filteredContent.map((item) => (
                      <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 p-4">
                        <div><h3 className="font-semibold">{item.title || 'Sem título'}</h3><p className="mt-1 text-sm text-gray-400">{item.creatorName} · {item.status} · {item.durationSeconds ?? '—'}s</p><p className="mt-1 text-xs text-gray-500">Autor UID: {item.creatorId} · Publicado: {formatDate(item.publishedAt)}</p></div>
                        {item.status !== 'pending_validation' && <button type="button" onClick={() => {
                          const status = item.status === 'published' ? 'unpublished' : 'published';
                          if (window.confirm(`${status === 'published' ? 'Publicar' : 'Despublicar'} "${item.title}"?`)) void perform(() => setAdminShortContentStatus({ contentId: item.id, status }), `Estado do conteúdo atualizado para ${status}.`);
                        }} className="rounded-full border border-white/10 px-4 py-2 text-sm">{item.status === 'published' ? 'Despublicar' : 'Publicar novamente'}</button>}
                        {item.status === 'pending_validation' && <span className="text-sm text-amber-300">Aguardando validação de mídia pelo backend</span>}
                      </article>
                    ))}</div> : <p className="rounded-xl border border-white/10 p-6 text-gray-400">Nenhum conteúdo retornado.</p>}
                    <p className="mt-4 text-xs text-gray-500">Remoção física não é oferecida para preservar comentários, curtidas, favoritos e vínculos. Despublicar mantém o registro e remove sua exibição pública.</p>
                  </>
                )}

                {section === 'comments' && (
                  comments.length ? <div className="space-y-3">{comments.map((comment) => (
                    <article key={comment.path} className="rounded-2xl border border-white/10 p-4">
                      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{comment.authorName}{comment.parentId ? ' · resposta' : ''}</h3><span className="text-xs text-gray-500">{comment.status} · {formatDate(comment.createdAt)}</span></div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-300">{comment.text}</p>
                      <button type="button" onClick={() => void perform(() => moderateAdminComment({ path: comment.path, status: comment.status === 'visible' ? 'hidden' : 'visible' }), 'Estado do comentário atualizado.')} className="mt-3 rounded-full border border-white/10 px-4 py-2 text-sm">{comment.status === 'visible' ? 'Ocultar' : 'Restaurar'}</button>
                    </article>
                  ))}</div> : <p className="rounded-xl border border-white/10 p-6 text-gray-400">Nenhum comentário retornado.</p>
                )}

                {section === 'notifications' && (
                  <form className="max-w-2xl space-y-4" onSubmit={(event) => {
                    event.preventDefault();
                    const ids = recipientIds.split(/[,\s]+/).map((id) => id.trim()).filter(Boolean);
                    if (!window.confirm(`Publicar "${announcementTitle.trim()}" para ${audience === 'all' ? 'todos os perfis elegíveis' : 'as contas informadas'}? Esta ação não pode ser desfeita.`)) return;
                    setError('');
                    setSuccess('');
                    void (async () => {
                      setLoading(true);
                      try {
                      const result = await publishAdminAnnouncement({
                        title: announcementTitle,
                        message: announcementMessage,
                        audience,
                        userIds: audience === 'selected' ? ids : [],
                      });
                      setAnnouncementTitle('');
                      setAnnouncementMessage('');
                      setSuccess(`Comunicado publicado para ${result.recipientCount} perfil(is) elegível(is).`);
                      } catch (publishError) {
                        setError(publishError instanceof Error ? publishError.message : 'Não foi possível publicar o comunicado.');
                      } finally {
                        setLoading(false);
                      }
                    })();
                  }}>
                    <p className="text-sm text-gray-400">O comunicado será gravado pelo backend e respeitará a preferência de comunicados de cada perfil. Push externo não será enviado.</p>
                    <label className="block text-sm">Título<input value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} maxLength={120} required className="mt-1 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3" /></label>
                    <label className="block text-sm">Mensagem<textarea value={announcementMessage} onChange={(event) => setAnnouncementMessage(event.target.value)} maxLength={2000} required className="mt-1 min-h-28 w-full rounded-xl border border-white/10 bg-black/20 p-4" /></label>
                    <label className="block text-sm">Destinatários<select value={audience} onChange={(event) => setAudience(event.target.value as 'all' | 'selected')} className="mt-1 w-full rounded-xl border border-white/10 bg-[#111114] px-4 py-3"><option value="all">Todos os perfis</option><option value="selected">Contas selecionadas por UID</option></select></label>
                    {audience === 'selected' && <label className="block text-sm">UIDs de contas, separados por vírgula<textarea value={recipientIds} onChange={(event) => setRecipientIds(event.target.value)} required className="mt-1 min-h-20 w-full rounded-xl border border-white/10 bg-black/20 p-3" /></label>}
                    <button type="submit" className="rounded-full bg-red-600 px-5 py-3 font-semibold">Publicar comunicado</button>
                    <p className="text-xs text-gray-500">A publicação é permanente e não oferece edição após enviar. Confira título, texto e público antes de confirmar.</p>
                  </form>
                )}

                {section === 'videos' && <CatalogManager collection="videos" />}
                {section === 'categories' && <CatalogManager collection="categories" />}
                {section === 'subcategories' && <CatalogManager collection="subcategories" />}
                {section === 'games' && <CatalogManager collection="games" />}
                {section === 'playlists' && <CatalogManager collection="playlists" />}
                {section === 'episodes' && (
                  <div className="space-y-10">
                    <section>
                      <h3 className="mb-4 text-xl font-bold">Temporadas</h3>
                      <CatalogManager collection="seasons" />
                    </section>
                    <section className="border-t border-white/10 pt-8">
                      <h3 className="mb-4 text-xl font-bold">Episódios</h3>
                      <CatalogManager collection="episodes" />
                    </section>
                  </div>
                )}

                {unavailableSections[section] && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-5">
                    <h3 className="font-semibold text-amber-200">Integração indisponível</h3>
                    <p className="mt-2 text-sm leading-relaxed text-gray-300">{unavailableSections[section]}</p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default AdminPage;
