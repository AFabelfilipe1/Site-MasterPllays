import { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import type { Profile } from '../types';

const AVATARS = ['🎮', '👾', '🎬', '🎧', '🚀', '⭐'];

export default function Profiles() {
  const { user, loading: authLoading } = useAuth();
  const {
    profiles,
    activeProfile,
    loading,
    error,
    createProfile,
    updateProfile,
    deleteProfile,
    selectProfile,
  } = useProfiles();
  const [editing, setEditing] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);
  const [message, setMessage] = useState('');

  if (authLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const openCreate = () => {
    setEditing(null);
    setName('');
    setBirthDate('');
    setAvatar(AVATARS[0]);
    setPersonalizationEnabled(true);
    setMessage('');
  };

  const openEdit = (profile: Profile) => {
    setEditing(profile);
    setName(profile.name);
    setBirthDate(profile.birthDate);
    setAvatar(profile.avatar);
    setPersonalizationEnabled(profile.personalizationEnabled);
    setMessage('');
  };

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-red-400">
              Conta e perfis
            </p>
            <h1 className="text-3xl font-black sm:text-4xl">Perfis</h1>
            <p className="mt-3 text-gray-400">
              Cada perfil mantém favoritos, coleções e histórico separados.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="rounded-full bg-red-600 px-5 py-3 font-semibold hover:bg-red-500"
          >
            Criar perfil
          </button>
        </header>

        {message && (
          <p role="status" className="mb-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
            {error}
          </p>
        )}

        {loading ? (
          <p className="rounded-2xl border border-white/[0.08] p-8 text-gray-400">
            Carregando perfis...
          </p>
        ) : profiles.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
            <div className="mx-auto mb-4 text-5xl">👤</div>
            <h2 className="text-xl font-bold">Nenhum perfil criado</h2>
            <p className="mt-2 text-gray-400">
              Crie o primeiro perfil para usar favoritos e histórico personalizado.
            </p>
          </section>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profiles.map((profile) => {
              const isActive = activeProfile?.id === profile.id;
              return (
                <article
                  key={profile.id}
                  className={`rounded-2xl border p-5 ${
                    isActive
                      ? 'border-red-500/50 bg-red-500/[0.08]'
                      : 'border-white/[0.08] bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-3xl">
                      {profile.avatar}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate font-bold">{profile.name}</h2>
                      <p className="mt-1 text-sm text-gray-400">
                        {profile.ageClassification}
                      </p>
                      {isActive && (
                        <span className="mt-2 inline-block rounded-full bg-red-600 px-2 py-1 text-xs font-bold">
                          Perfil ativo
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-5 flex gap-2">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => {
                          selectProfile(profile.id);
                          setMessage(`${profile.name} está ativo.`);
                        }}
                        className="flex-1 rounded-full bg-red-600 px-3 py-2 text-sm font-semibold"
                      >
                        Selecionar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(profile)}
                      className="rounded-full border border-white/10 px-3 py-2 text-sm"
                    >
                      Editar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <section className="mt-8 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-8">
          <h2 className="text-xl font-bold">
            {editing ? 'Editar perfil' : 'Criar perfil'}
          </h2>
          <form
            className="mt-5 grid gap-5 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              setMessage('');
              try {
                if (editing) {
                  await updateProfile({
                    ...editing,
                    name,
                    birthDate,
                    avatar,
                    personalizationEnabled,
                  });
                  setEditing(null);
                  setMessage('Perfil atualizado.');
                } else {
                  await createProfile(
                    name,
                    birthDate,
                    avatar,
                    personalizationEnabled,
                  );
                  setMessage('Perfil criado.');
                }
              } catch (err) {
                setMessage(
                  err instanceof Error ? err.message : 'Não foi possível salvar o perfil.',
                );
              }
            }}
          >
            <label className="sm:col-span-2">
              <span className="mb-2 block text-sm text-gray-300">Nome do perfil</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={50}
                required
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3"
              />
            </label>
            <label>
              <span className="mb-2 block text-sm text-gray-300">Data de nascimento</span>
              <input
                type="date"
                value={birthDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setBirthDate(event.target.value)}
                required
                className="w-full rounded-xl border border-white/10 bg-[#0b0b0e] px-4 py-3"
              />
            </label>
            <fieldset>
              <legend className="mb-2 text-sm text-gray-300">Avatar</legend>
              <div className="flex flex-wrap gap-2">
                {AVATARS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setAvatar(item)}
                    aria-pressed={avatar === item}
                    className={`flex h-12 w-12 items-center justify-center rounded-full border text-2xl ${
                      avatar === item
                        ? 'border-red-500 bg-red-500/10'
                        : 'border-white/10'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="sm:col-span-2 flex items-center gap-3 rounded-xl border border-white/10 p-4 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={personalizationEnabled}
                onChange={(event) =>
                  setPersonalizationEnabled(event.target.checked)
                }
                className="h-4 w-4 accent-red-600"
              />
              Usar recomendações personalizadas neste perfil
            </label>
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button
                type="submit"
                className="rounded-full bg-red-600 px-5 py-3 font-semibold"
              >
                {editing ? 'Salvar alterações' : 'Criar perfil'}
              </button>
              {editing && (
                <>
                  <button
                    type="button"
                    onClick={openCreate}
                    className="rounded-full border border-white/10 px-5 py-3"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`Excluir o perfil ${editing.name}?`)) return;
                      await deleteProfile(editing.id);
                      setEditing(null);
                      setMessage('Perfil excluído.');
                    }}
                    className="rounded-full border border-red-500/30 px-5 py-3 text-red-300"
                  >
                    Excluir perfil
                  </button>
                </>
              )}
              <Link
                to="/favoritos"
                className="rounded-full border border-white/10 px-5 py-3"
              >
                Favoritos
              </Link>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
