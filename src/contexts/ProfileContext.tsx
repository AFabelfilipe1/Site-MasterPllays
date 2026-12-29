import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import type { Profile } from '../types';
import {
  calculateAgeClassification,
  createProfileId,
  listProfiles,
  removeProfile,
  saveProfile,
} from '../services/profileService';
import { ProfileContext } from './profile-context';

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProfiles = useCallback(async () => {
    if (!user) {
      setProfiles([]);
      setActiveProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await listProfiles(user.uid);
      const normalized = next.map((profile) => ({
        ...profile,
        ageClassification: calculateAgeClassification(profile.birthDate),
      }));
      setProfiles(normalized);
      const savedId = window.localStorage.getItem(
        `masterpllays-active-profile:${user.uid}`,
      );
      const selected =
        normalized.find((profile) => profile.id === savedId) ??
        normalized[0] ??
        null;
      setActiveProfile(selected);
      if (selected) {
        window.localStorage.setItem(
          `masterpllays-active-profile:${user.uid}`,
          selected.id,
        );
      } else {
        window.localStorage.removeItem(
          `masterpllays-active-profile:${user.uid}`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os perfis.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  const createProfile = async (
    name: string,
    birthDate: string,
    avatar: string,
    personalizationEnabled = true,
  ) => {
    if (!user) throw new Error('Entre na sua conta para criar um perfil.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Informe o nome do perfil.');
    if (!birthDate) throw new Error('Informe a data de nascimento.');
    const now = Date.now();
    const profile: Profile = {
      id: createProfileId(),
      name: cleanName.slice(0, 50),
      avatar,
      birthDate,
      ageClassification: calculateAgeClassification(birthDate),
      personalizationEnabled,
      createdAt: now,
      updatedAt: now,
    };
    await saveProfile(user.uid, profile);
    await refreshProfiles();
  };

  const updateProfile = async (profile: Profile) => {
    if (!user) throw new Error('Entre na sua conta para editar um perfil.');
    const updated: Profile = {
      ...profile,
      name: profile.name.trim().slice(0, 50),
      ageClassification: calculateAgeClassification(profile.birthDate),
      updatedAt: Date.now(),
    };
    await saveProfile(user.uid, updated);
    await refreshProfiles();
  };

  const deleteProfile = async (profileId: string) => {
    if (!user) return;
    await removeProfile(user.uid, profileId);
    await refreshProfiles();
  };

  const selectProfile = (profileId: string) => {
    if (!user) return;
    const selected = profiles.find((profile) => profile.id === profileId) ?? null;
    setActiveProfile(selected);
    if (selected) {
      window.localStorage.setItem(
        `masterpllays-active-profile:${user.uid}`,
        selected.id,
      );
    }
  };

  const clearActiveProfile = () => {
    if (user) {
      window.localStorage.removeItem(
        `masterpllays-active-profile:${user.uid}`,
      );
    }
    setActiveProfile(null);
  };

  return (
    <ProfileContext.Provider
      value={{
        profiles,
        activeProfile,
        loading,
        error,
        createProfile,
        updateProfile,
        deleteProfile,
        selectProfile,
        clearActiveProfile,
        refreshProfiles,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
};
