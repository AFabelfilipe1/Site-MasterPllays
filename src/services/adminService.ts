import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

export interface AdminMetric {
  value: number | null;
  available: boolean;
  reason?: string;
}

export interface AdminSummary {
  metrics: Record<string, AdminMetric>;
}

export interface AdminUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  createdAt: string | null;
  disabled: boolean;
  admin: boolean;
  liveManager: boolean;
  profileCount: number;
  profiles: Array<{ id: string; name: string | null; ageClassification: string | null }>;
}

export interface AdminReport {
  id: string;
  targetType: string;
  targetId: string | null;
  reason: string;
  status: string;
  createdAt: number | null;
  adminNote: string;
}

export interface AdminLiveAuthorization {
  id: string;
  userId: string;
  status: string;
  requestedAt: number | null;
  reviewedAt: number | null;
  channelId: string | null;
}

export interface AdminShortContent {
  id: string;
  kind: 'clip' | 'story';
  title: string;
  creatorId: string;
  creatorName: string;
  status: string;
  publishedAt: number | null;
  durationSeconds: number | null;
}

export interface AdminComment {
  id: string;
  path: string;
  contentId: string | null;
  authorName: string;
  text: string;
  status: string;
  parentId: string | null;
  createdAt: number | null;
}

export type AdminCatalogCollection =
  | 'videos'
  | 'categories'
  | 'subcategories'
  | 'games'
  | 'playlists'
  | 'seasons'
  | 'episodes';

export interface AdminCatalogItem {
  id: string;
  [key: string]: unknown;
}

function callable<Input, Output>(name: string) {
  return async (data: Input): Promise<Output> => {
    const functionsClient = functions;
    if (!functionsClient) throw new Error('Firebase Functions não está configurado.');
    const result = await httpsCallable<Input, Output>(functionsClient, name)(data);
    return result.data;
  };
}

export const getAdminSummary = callable<Record<string, never>, AdminSummary>('getAdminSummary');
export const listAdminUsers = callable<{ pageToken?: string }, { users: AdminUser[]; nextPageToken: string | null }>('listAdminUsers');
export const listAdminReports = callable<{ status?: string }, { reports: AdminReport[] }>('listAdminReports');
export const resolveAdminReport = callable<
  { reportId: string; status: 'accepted' | 'rejected'; adminNote: string },
  { resolved: boolean; reporterNotifiedProfiles: number }
>('resolveAdminReport');
export const listLiveAuthorizations = callable<
  Record<string, never>,
  { authorizations: AdminLiveAuthorization[] }
>('listLiveAuthorizations');
export const reviewLiveAuthorization = callable<
  { userId: string; status: 'approved' | 'rejected' | 'revoked'; channelId?: string },
  { updated: boolean }
>('reviewLiveAuthorization');
export const publishAdminAnnouncement = callable<
  { title: string; message: string; audience: 'all' | 'selected'; userIds: string[] },
  { published: boolean; recipientCount: number; announcementId: string }
>('publishAdminAnnouncement');
export const listAdminShortContent = callable<
  { kind: 'clip' | 'story' },
  { items: AdminShortContent[] }
>('listAdminShortContent');
export const setAdminShortContentStatus = callable<
  { contentId: string; status: 'published' | 'unpublished' },
  { updated: boolean }
>('setAdminShortContentStatus');
export const listAdminComments = callable<
  Record<string, never>,
  { comments: AdminComment[] }
>('listAdminComments');
export const moderateAdminComment = callable<
  { path: string; status: 'visible' | 'hidden' },
  { updated: boolean }
>('moderateAdminComment');
export const listAdminCatalog = callable<
  { collection: AdminCatalogCollection; pageToken?: string },
  { items: AdminCatalogItem[]; nextPageToken: string | null }
>('listAdminCatalog');
export const saveAdminCatalogItem = callable<
  { collection: AdminCatalogCollection; id: string; data: Record<string, unknown> },
  { saved: boolean; id: string }
>('saveAdminCatalogItem');
export const deleteAdminCatalogItem = callable<
  { collection: AdminCatalogCollection; id: string },
  { deleted: boolean }
>('deleteAdminCatalogItem');
