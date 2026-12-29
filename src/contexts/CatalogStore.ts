import { createContext } from 'react';
import type { ContentCategory, Playlist, Video } from '../types';
import type { CatalogGame } from '../types/catalog';

export interface CatalogContextValue {
  loading: boolean;
  error: string | null;
  notice: string | null;
  source: 'firestore' | 'legacy';
  videos: Video[];
  playlists: Playlist[];
  categories: ContentCategory[];
  games: CatalogGame[];
  hasMoreVideos: boolean;
  loadMoreVideos: () => Promise<void>;
  reload: () => Promise<void>;
  getVideoById: (videoId: string) => Promise<Video | null>;
  getPlaylistById: (playlistId: string) => Promise<Playlist | null>;
  getVideosByIds: (videoIds: string[]) => Promise<Video[]>;
}

export const CatalogContext = createContext<CatalogContextValue | null>(null);
