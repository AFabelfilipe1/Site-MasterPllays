import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AgeClassification,
  Collection,
  PlaybackHistoryItem,
  Profile,
} from '../types';

const memoryPrefix = 'masterpllays-personal';

const safeLocalKey = (userId: string, profileId: string, area: string) =>
  `${memoryPrefix}:${userId}:${profileId}:${area}`;

const readLocal = <T>(key: string, fallback: T): T => {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn('Não foi possível salvar dados locais do perfil.', error);
  }
};

export const calculateAgeClassification = (
  birthDate: string,
  now = new Date(),
): AgeClassification => {
  const birth = new Date(`${birthDate}T12:00:00`);
  if (Number.isNaN(birth.getTime())) return 'Adulto';

  let age = now.getFullYear() - birth.getFullYear();
  const monthDifference = now.getMonth() - birth.getMonth();
  if (
    monthDifference < 0 ||
    (monthDifference === 0 && now.getDate() < birth.getDate())
  ) {
    age -= 1;
  }

  if (age <= 11) return 'Criança';
  if (age <= 17) return 'Adolescente';
  return 'Adulto';
};

export const createProfileId = () =>
  `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const profileCollection = (userId: string) =>
  collection(db!, 'users', userId, 'profiles');

export async function listProfiles(userId: string): Promise<Profile[]> {
  if (db) {
    const snapshot = await getDocs(profileCollection(userId));
    return snapshot.docs.map((item) => item.data() as DocumentData as Profile);
  }
  return readLocal<Profile[]>(`${memoryPrefix}:${userId}:profiles`, []);
}

export async function saveProfile(
  userId: string,
  profile: Profile,
): Promise<void> {
  if (db) {
    await setDoc(doc(db, 'users', userId, 'profiles', profile.id), profile);
    return;
  }
  const profiles = await listProfiles(userId);
  const next = profiles.some((item) => item.id === profile.id)
    ? profiles.map((item) => (item.id === profile.id ? profile : item))
    : [...profiles, profile];
  writeLocal(`${memoryPrefix}:${userId}:profiles`, next);
}

export async function removeProfile(
  userId: string,
  profileId: string,
): Promise<void> {
  if (db) {
    await deleteDoc(doc(db, 'users', userId, 'profiles', profileId));
  } else {
    const profiles = await listProfiles(userId);
    writeLocal(
      `${memoryPrefix}:${userId}:profiles`,
      profiles.filter((item) => item.id !== profileId),
    );
  }

  [
    'favorites',
    'collections',
    'history',
  ].forEach((area) =>
    window.localStorage.removeItem(safeLocalKey(userId, profileId, area)),
  );
}

export async function listFavorites(
  userId: string,
  profileId: string,
): Promise<string[]> {
  if (db) {
    const snapshot = await getDocs(
      collection(db, 'users', userId, 'profiles', profileId, 'favorites'),
    );
    return snapshot.docs.map((item) => item.id);
  }
  return readLocal<string[]>(
    safeLocalKey(userId, profileId, 'favorites'),
    [],
  );
}

export async function setFavorite(
  userId: string,
  profileId: string,
  videoId: string,
  favored: boolean,
): Promise<void> {
  if (db) {
    const ref = doc(
      db,
      'users',
      userId,
      'profiles',
      profileId,
      'favorites',
      videoId,
    );
    if (favored) {
      await setDoc(ref, { videoId, updatedAt: Date.now() });
    } else {
      await deleteDoc(ref);
    }
    return;
  }
  const favorites = await listFavorites(userId, profileId);
  const next = favored
    ? [...new Set([...favorites, videoId])]
    : favorites.filter((item) => item !== videoId);
  writeLocal(safeLocalKey(userId, profileId, 'favorites'), next);
}

export async function listCollections(
  userId: string,
  profileId: string,
): Promise<Collection[]> {
  if (db) {
    const snapshot = await getDocs(
      collection(db, 'users', userId, 'profiles', profileId, 'collections'),
    );
    return snapshot.docs.map((item) => item.data() as Collection);
  }
  return readLocal<Collection[]>(
    safeLocalKey(userId, profileId, 'collections'),
    [],
  );
}

export async function saveCollection(
  userId: string,
  profileId: string,
  item: Collection,
): Promise<void> {
  if (db) {
    await setDoc(
      doc(db, 'users', userId, 'profiles', profileId, 'collections', item.id),
      item,
    );
    return;
  }
  const collections = await listCollections(userId, profileId);
  const next = collections.some((entry) => entry.id === item.id)
    ? collections.map((entry) => (entry.id === item.id ? item : entry))
    : [...collections, item];
  writeLocal(safeLocalKey(userId, profileId, 'collections'), next);
}

export async function removeCollection(
  userId: string,
  profileId: string,
  collectionId: string,
): Promise<void> {
  if (db) {
    await deleteDoc(
      doc(db, 'users', userId, 'profiles', profileId, 'collections', collectionId),
    );
    return;
  }
  const collections = await listCollections(userId, profileId);
  writeLocal(
    safeLocalKey(userId, profileId, 'collections'),
    collections.filter((item) => item.id !== collectionId),
  );
}

export async function listHistory(
  userId: string,
  profileId: string,
): Promise<PlaybackHistoryItem[]> {
  if (db) {
    const snapshot = await getDocs(
      collection(db, 'users', userId, 'profiles', profileId, 'history'),
    );
    return snapshot.docs.map((item) => item.data() as PlaybackHistoryItem);
  }
  return readLocal<PlaybackHistoryItem[]>(
    safeLocalKey(userId, profileId, 'history'),
    [],
  );
}

export async function saveHistoryItem(
  userId: string,
  profileId: string,
  item: PlaybackHistoryItem,
): Promise<void> {
  if (db) {
    await setDoc(
      doc(db, 'users', userId, 'profiles', profileId, 'history', item.videoId),
      item,
    );
    return;
  }
  const history = await listHistory(userId, profileId);
  const next = [
    item,
    ...history.filter((entry) => entry.videoId !== item.videoId),
  ];
  writeLocal(safeLocalKey(userId, profileId, 'history'), next);
}

export async function removeHistoryItem(
  userId: string,
  profileId: string,
  videoId: string,
): Promise<void> {
  if (db) {
    await deleteDoc(
      doc(db, 'users', userId, 'profiles', profileId, 'history', videoId),
    );
    return;
  }
  const history = await listHistory(userId, profileId);
  writeLocal(
    safeLocalKey(userId, profileId, 'history'),
    history.filter((item) => item.videoId !== videoId),
  );
}

export async function clearHistory(
  userId: string,
  profileId: string,
): Promise<void> {
  if (db) {
    const snapshot = await getDocs(
      collection(db, 'users', userId, 'profiles', profileId, 'history'),
    );
    await Promise.all(snapshot.docs.map((item) => deleteDoc(item.ref)));
    return;
  }
  writeLocal(safeLocalKey(userId, profileId, 'history'), []);
}

export async function listShortFavorites(
  userId: string,
  profileId: string,
  kind: 'clip' | 'story',
): Promise<string[]> {
  const area = `${kind}-favorites`;
  if (db) {
    const snapshot = await getDocs(
      collection(db, 'users', userId, 'profiles', profileId, area),
    );
    return snapshot.docs.map((item) => item.id);
  }
  return readLocal<string[]>(safeLocalKey(userId, profileId, area), []);
}

export async function setShortFavorite(
  userId: string,
  profileId: string,
  kind: 'clip' | 'story',
  contentId: string,
  favored: boolean,
): Promise<void> {
  const area = `${kind}-favorites`;
  if (db) {
    const ref = doc(
      db,
      'users',
      userId,
      'profiles',
      profileId,
      area,
      contentId,
    );
    if (favored) {
      await setDoc(ref, { contentId, kind, updatedAt: Date.now() });
    } else {
      await deleteDoc(ref);
    }
    return;
  }
  const favorites = await listShortFavorites(userId, profileId, kind);
  const next = favored
    ? [...new Set([...favorites, contentId])]
    : favorites.filter((item) => item !== contentId);
  writeLocal(safeLocalKey(userId, profileId, area), next);
}
