import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import type {
  ModerationReport,
  ShortComment,
  ShortContent,
  TwitchChannel,
} from '../types';

const localPrefix = 'masterpllays-short-content';

const readLocal = <T>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export async function hasPublisherPermission(user: User): Promise<boolean> {
  const token = await user.getIdTokenResult();
  return token.claims.admin === true || token.claims.liveManager === true;
}

export async function hasAdminPermission(user: User): Promise<boolean> {
  const token = await user.getIdTokenResult();
  return token.claims.admin === true;
}

export async function listShortContent(
  kind: 'clip' | 'story',
): Promise<ShortContent[]> {
  if (db) {
    const snapshot = await getDocs(query(
      collection(db, 'shortContent'),
      where('kind', '==', kind),
      where('status', '==', 'published'),
      orderBy('publishedAt', 'desc'),
    ));
    return snapshot.docs
      .map((item) => item.data() as DocumentData as ShortContent)
      .filter((item) => item.kind === kind && item.status === 'published');
  }
  return readLocal<ShortContent[]>(
    `${localPrefix}:${kind}`,
    [],
  );
}

export const validateExternalMedia = (
  url: string,
  kind: 'clip' | 'story',
): { valid: boolean; message: string } => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, message: 'Informe um endereço HTTPS válido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, message: 'Somente links HTTPS serão aceitos.' };
  }

  const path = parsed.pathname.toLowerCase();
  const supported = [
    '.mp4',
    '.webm',
    '.mov',
    '.m3u8',
  ].some((extension) => path.endsWith(extension));

  if (!supported) {
    return {
      valid: false,
      message:
        kind === 'clip'
          ? 'Use um link direto compatível com vídeo horizontal.'
          : 'Use um link direto compatível com vídeo vertical.',
    };
  }

  return {
    valid: true,
    message:
      'Formato básico validado. Proporção e duração exigem validação pelo backend de mídia.',
  };
};

export async function listShortComments(
  contentId: string,
): Promise<ShortComment[]> {
  if (!db) return [];
  const snapshot = await getDocs(
    query(
      collection(db, 'shortContent', contentId, 'comments'),
      where('status', '==', 'visible'),
      orderBy('createdAt', 'asc'),
    ),
  );
  return snapshot.docs.map((item) => item.data() as ShortComment);
}

export async function createShortComment(
  contentId: string,
  user: User,
  text: string,
  parentId?: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const cleanText = text.trim();
  if (!cleanText) throw new Error('Escreva um comentário.');
  if (cleanText.length > 2000) {
    throw new Error('O comentário deve ter no máximo 2.000 caracteres.');
  }
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'shortContent', contentId, 'comments', id), {
    id,
    contentId,
    authorId: user.uid,
    authorName:
      user.displayName?.trim() ||
      user.email?.split('@')[0] ||
      'Usuário',
    text: cleanText,
    parentId: parentId || null,
    createdAt: Date.now(),
    status: 'visible',
  });
}

export async function removeShortComment(
  contentId: string,
  commentId: string,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  await deleteDoc(doc(db, 'shortContent', contentId, 'comments', commentId));
}

export async function createModerationReport(
  user: User,
  report: Omit<ModerationReport, 'id' | 'reporterId' | 'status' | 'createdAt'>,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const reason = report.reason.trim();
  if (!reason) throw new Error('Informe o motivo da denúncia.');
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'reports', id), {
    ...report,
    id,
    reporterId: user.uid,
    reason: reason.slice(0, 500),
    status: 'pending',
    createdAt: Date.now(),
  });
}

export async function listTwitchChannels(): Promise<TwitchChannel[]> {
  if (!db) return [];
  const snapshot = await getDocs(collection(db, 'twitchChannels'));
  return snapshot.docs
    .map((item) => item.data() as TwitchChannel)
    .sort((left, right) => left.displayName.localeCompare(right.displayName));
}

export async function createLiveAuthorization(
  user: User,
): Promise<void> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const id = user.uid;
  await setDoc(doc(db, 'liveAuthorizations', id), {
    id,
    userId: user.uid,
    status: 'pending',
    requestedAt: Date.now(),
  });
}

export async function toggleShortLike(
  contentId: string,
  user: User,
): Promise<boolean> {
  if (!db) throw new Error('Cloud Firestore não está configurado.');
  const ref = doc(db, 'shortContent', contentId, 'likes', user.uid);
  const snapshot = await getDoc(ref);
  const liked = snapshot.exists();
  if (liked) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, { userId: user.uid, createdAt: Date.now() });
  }
  return !liked;
}
