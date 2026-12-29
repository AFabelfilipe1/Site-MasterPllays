import { createContext } from 'react';
import type { Profile } from '../types';

export interface ProfileContextType {
  profiles: Profile[];
  activeProfile: Profile | null;
  loading: boolean;
  error: string | null;
  createProfile: (
    name: string,
    birthDate: string,
    avatar: string,
    personalizationEnabled?: boolean,
  ) => Promise<void>;
  updateProfile: (profile: Profile) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
  selectProfile: (profileId: string) => void;
  clearActiveProfile: () => void;
  refreshProfiles: () => Promise<void>;
}

export const ProfileContext = createContext<ProfileContextType | undefined>(
  undefined,
);
