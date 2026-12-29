import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { useProfiles } from '../hooks/useProfiles';
import { useEffect, useState } from 'react';
import {
  getNotificationPreferences,
  saveNotificationPreferences,
} from '../services/notificationService';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from '../types';

const themeOptions = [
  {
    value: 'dark',
    title: 'Modo escuro',
    description: 'Fundo escuro com os destaques vermelhos do MasterPllays.',
  },
  {
    value: 'light',
    title: 'Modo claro',
    description: 'Fundo claro e textos escuros para ambientes iluminados.',
  },
] as const;

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const { activeProfile } = useProfiles();
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [preferencesError, setPreferencesError] = useState('');
  const [preferencesSaved, setPreferencesSaved] = useState(false);

  useEffect(() => {
    if (!user || !activeProfile) {
      setPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
      setPreferencesLoading(false);
      return;
    }
    setPreferencesLoading(true);
    setPreferencesError('');
    void getNotificationPreferences(user.uid, activeProfile.id)
      .then(setPreferences)
      .catch((error: unknown) => setPreferencesError(
        error instanceof Error ? error.message : 'Não foi possível carregar as preferências.',
      ))
      .finally(() => setPreferencesLoading(false));
  }, [user, activeProfile]);

  const notificationOptions: Array<[keyof NotificationPreferences, string]> = [
    ['lives', 'Lives de amigos'],
    ['videos', 'Novos vídeos'],
    ['episodes', 'Novos episódios'],
    ['clips', 'Novos Clipes'],
    ['stories', 'Novos Stories'],
    ['announcements', 'Comunicados administrativos'],
    ['reportResults', 'Resultado de denúncias'],
  ];

  const togglePreference = async (key: keyof NotificationPreferences) => {
    if (!user || !activeProfile) return;
    const updated = { ...preferences, [key]: !preferences[key] };
    setPreferencesError('');
    setPreferencesSaved(false);
    try {
      await saveNotificationPreferences(user.uid, activeProfile.id, updated);
      setPreferences(updated);
      setPreferencesSaved(true);
    } catch (error) {
      setPreferencesError(error instanceof Error ? error.message : 'Não foi possível salvar.');
    }
  };

  return (
    <main className="min-h-screen bg-[#09090b] px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-red-400">
            Preferências gerais
          </p>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Configurações
          </h1>
          <p className="mt-3 text-gray-400">
            Escolha como o MasterPllays será exibido neste navegador.
          </p>
        </header>

        <section
          aria-labelledby="theme-heading"
          className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 shadow-xl shadow-black/10 sm:p-8"
        >
          <h2 id="theme-heading" className="text-xl font-bold">
            Aparência
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            O tema é uma preferência global do site, não individual por perfil.
            A escolha fica salva neste navegador e dispositivo.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {themeOptions.map((option) => {
              const isSelected = theme === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  aria-pressed={isSelected}
                  className={`rounded-2xl border p-5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                    isSelected
                      ? 'border-red-500 bg-red-500/10'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                  }`}
                >
                  <span className="flex items-center justify-between gap-3 font-semibold">
                    {option.title}
                    <span
                      aria-hidden="true"
                      className={`h-3 w-3 rounded-full ${
                        isSelected ? 'bg-red-500' : 'bg-gray-600'
                      }`}
                    />
                  </span>
                  <span className="mt-2 block text-sm leading-relaxed text-gray-400">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section
          aria-labelledby="notification-settings-heading"
          className="mt-5 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-8"
        >
          <h2 id="notification-settings-heading" className="text-xl font-bold">
            Notificações internas
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            Preferências separadas para o perfil {activeProfile?.name ?? 'ativo'}. A central interna permanece disponível; estas opções controlam apenas quais tipos de aviso são gerados.
          </p>
          {!user || !activeProfile ? (
            <p className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200">
              Entre e selecione um perfil para salvar preferências no Firestore.
            </p>
          ) : preferencesLoading ? (
            <p className="mt-5 text-sm text-gray-400">Carregando preferências...</p>
          ) : (
            <div className="mt-5 divide-y divide-white/[0.08]">
              {notificationOptions.map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-4 py-4">
                  <span className="text-sm font-medium">{label}</span>
                  <input
                    type="checkbox"
                    checked={preferences[key]}
                    onChange={() => void togglePreference(key)}
                    aria-label={label}
                    className="h-5 w-5 accent-red-600"
                  />
                </label>
              ))}
            </div>
          )}
          {preferencesError && <p role="alert" className="mt-4 text-sm text-red-300">{preferencesError}</p>}
          {preferencesSaved && <p role="status" className="mt-4 text-sm text-emerald-300">Preferência salva.</p>}
          <div className="mt-6 rounded-xl border border-white/10 bg-black/10 p-4">
            <h3 className="font-semibold">Notificações push</h3>
            <p className="mt-1 text-sm text-gray-400">
              Push externo ainda não está configurado. Firebase Cloud Messaging, service worker e chaves Web Push são necessários; nenhuma permissão do navegador é solicitada até essa integração existir.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
