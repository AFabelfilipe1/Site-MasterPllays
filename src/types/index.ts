export interface Video {
  id: string;
  youtubeId?: string;
  playlistIds?: string[];
  title: string;
  thumbnail: string;
  category: string;
  subcategory?: string;
  seasonId?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  duration: string;
  views?: string;
  uploadDate?: string;
  isNew?: boolean;
  isFeatured?: boolean;
  description?: string;
  creator?: string;
  tags?: string[];
}

export interface Playlist {
  id: string;
  name: string;
  category: string;
  subcategory?: string;
  description: string;
  thumbnail: string;
  videoCount: number;
  videoIds: string[];
  seasons?: Season[];
  creator?: string;
  isNew?: boolean;
}

export interface Season {
  id: string;
  title: string;
  order: number;
  episodeIds: string[];
}

export interface ContentCategory {
  id: string;
  label: string;
  subcategories: string[];
  legacyCategory?: string;
}

export interface Plan {
  nome: string;
  precoBase: string;
  desconto?: number;
  precoComDesconto?: string;
  periodoDesconto?: string;
  recursos: string[];
}

export type AgeClassification = 'Criança' | 'Adolescente' | 'Adulto';

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  birthDate: string;
  ageClassification: AgeClassification;
  personalizationEnabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  videoIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlaybackHistoryItem {
  videoId: string;
  positionSeconds: number;
  durationSeconds: number;
  progressPercent: number;
  completed: boolean;
  updatedAt: number;
}

export type ShortContentKind = 'clip' | 'story';

export interface ShortContent {
  id: string;
  kind: ShortContentKind;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  game?: string;
  thumbnailUrl?: string;
  mediaUrl: string;
  aspectRatio: '16:9' | '9:16';
  durationSeconds: number;
  publishedAt: number;
  status: 'pending_validation' | 'published' | 'unpublished';
  likes: number;
}

export interface ShortComment {
  id: string;
  contentId: string;
  authorId: string;
  authorName: string;
  text: string;
  parentId?: string;
  createdAt: number;
  status: 'visible' | 'hidden';
}

export interface TwitchChannel {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  twitchUserId?: string;
  status: 'online' | 'offline' | 'unknown';
  title?: string;
  gameName?: string;
  thumbnailUrl?: string;
  lastCheckedAt?: number;
  transmissionId?: string;
}

export interface LiveAuthorization {
  id: string;
  userId: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  requestedAt: number;
  reviewedAt?: number;
  channelId?: string;
}

export interface ModerationReport {
  id: string;
  targetType: 'clip' | 'story' | 'comment' | 'reply';
  targetId: string;
  reporterId: string;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  resolvedAt?: number;
}

export type NotificationKind =
  | 'live'
  | 'video'
  | 'episode'
  | 'clip'
  | 'story'
  | 'report'
  | 'announcement';

export interface UserNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
  href?: string;
}

export interface NotificationPreferences {
  lives: boolean;
  videos: boolean;
  episodes: boolean;
  clips: boolean;
  stories: boolean;
  announcements: boolean;
  reportResults: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  lives: true,
  videos: true,
  episodes: true,
  clips: true,
  stories: true,
  announcements: true,
  reportResults: true,
};

export type ErrorCode =
  | 'auth/invalid-email'
  | 'auth/user-disabled'
  | 'auth/user-not-found'
  | 'auth/wrong-password'
  | 'auth/email-already-in-use'
  | 'auth/weak-password'
  | 'auth/network-request-failed'
  | 'auth/requires-recent-login'
  | string;
