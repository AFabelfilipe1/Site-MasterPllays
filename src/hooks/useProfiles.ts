import { useContext } from 'react';
import { ProfileContext } from '../contexts/profile-context';

export const useProfiles = () => {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfiles deve ser usado dentro de ProfileProvider.');
  }
  return context;
};
