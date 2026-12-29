import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
  type UserNotification,
} from '../types';

const profilePath = (userId: string, profileId: string) =>
  ['users', userId, 'profiles', profileId] as const;

const notificationsRef = (userId: string, profileId: string) =>
  collection(db!, ...profilePath(userId, profileId), 'notifications');

const preferencesRef = (userId: string, profileId: string) =>
  doc(db!, ...profilePath(userId, profileId), 'notificationPreferences', 'settings');

export function subscribeToNotifications(
  userId: string,
  profileId: string,
  onChange: (items: UserNotification[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const notificationsQuery = query(
    notificationsRef(userId, profileId),
    orderBy('createdAt', 'desc'),
    limit(100),
  );
  return onSnapshot(
    notificationsQuery,
    (snapshot) =>
      onChange(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }) as UserNotification),
      ),
    onError,
  );
}

export function subscribeToUnreadCount(
  userId: string,
  profileId: string,
  onChange: (count: number) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  return onSnapshot(
    query(notificationsRef(userId, profileId), where('read', '==', false)),
    (snapshot) => onChange(snapshot.size),
    onError,
  );
}

export async function loadOlderNotifications(
  userId: string,
  profileId: string,
  cursorId: string,
): Promise<UserNotification[]> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const ref = notificationsRef(userId, profileId);
  const cursor = await getDoc(doc(ref, cursorId));
  if (!cursor.exists()) return [];
  const snapshot = await getDocs(
    query(ref, orderBy('createdAt', 'desc'), startAfter(cursor), limit(100)),
  );
  return snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }) as UserNotification);
}

export async function getNotificationPreferences(
  userId: string,
  profileId: string,
): Promise<NotificationPreferences> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const snapshot = await getDoc(preferencesRef(userId, profileId));
  if (!snapshot.exists()) return DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...snapshot.data(),
  } as NotificationPreferences;
}

export async function saveNotificationPreferences(
  userId: string,
  profileId: string,
  preferences: NotificationPreferences,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  await setDoc(preferencesRef(userId, profileId), preferences);
}

export async function markNotificationRead(
  userId: string,
  profileId: string,
  notificationId: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  await updateDoc(
    doc(notificationsRef(userId, profileId), notificationId),
    { read: true, updatedAt: Date.now() },
  );
}

export async function markAllNotificationsRead(
  userId: string,
  profileId: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const snapshot = await getDocs(notificationsRef(userId, profileId));
  const unread = snapshot.docs.filter((item) => item.data().read !== true);
  for (let offset = 0; offset < unread.length; offset += 500) {
    const batch = writeBatch(db);
    unread.slice(offset, offset + 500).forEach((item) =>
      batch.update(item.ref, { read: true, updatedAt: Date.now() }),
    );
    await batch.commit();
  }
}

export async function deleteNotification(
  userId: string,
  profileId: string,
  notificationId: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  await deleteDoc(doc(notificationsRef(userId, profileId), notificationId));
}

export async function deleteNotifications(
  userId: string,
  profileId: string,
  notificationIds: string[],
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  for (let offset = 0; offset < notificationIds.length; offset += 500) {
    const batch = writeBatch(db);
    notificationIds.slice(offset, offset + 500).forEach((notificationId) => {
      batch.delete(doc(notificationsRef(userId, profileId), notificationId));
    });
    await batch.commit();
  }
}

export async function clearNotifications(
  userId: string,
  profileId: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const ref = notificationsRef(userId, profileId);
  let hasMore = true;
  while (hasMore) {
    const snapshot = await getDocs(query(ref, limit(500)));
    if (snapshot.empty) {
      hasMore = false;
      continue;
    }
    const batch = writeBatch(db);
    snapshot.docs.forEach((item) => batch.delete(item.ref));
    await batch.commit();
  }
}
