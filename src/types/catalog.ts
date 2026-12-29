export type CatalogStatus = 'draft' | 'published' | 'unpublished' | 'archived';

export interface CatalogCategory {
  id: string;
  name: string;
  description: string;
  slug: string;
  thumbnailUrl?: string;
  legacyCategory?: string;
  active: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogSubcategory {
  id: string;
  name: string;
  categoryId: string;
  slug: string;
  description: string;
  active: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogGame {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  thumbnailUrl?: string;
  active: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogVideoDocument {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  playbackUrl: string;
  playbackValidated: boolean;
  categoryId: string;
  subcategoryId?: string;
  gameId?: string;
  playlistIds: string[];
  status: CatalogStatus;
  duration: string;
  durationSeconds?: number;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
  createdBy: string | null;
  order: number;
  youtubeId?: string;
  views?: string;
  uploadDate?: string;
  isNew?: boolean;
  isFeatured?: boolean;
  creator?: string;
  tags?: string[];
}

export interface CatalogPlaylistDocument {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  categoryId: string;
  subcategoryId?: string;
  gameId?: string;
  status: CatalogStatus;
  playlistValidated: boolean;
  videoIds: string[];
  seasonIds: string[];
  order: number;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
  creator?: string;
  isNew?: boolean;
}

export interface CatalogSeasonDocument {
  id: string;
  playlistId: string;
  title: string;
  description: string;
  seasonNumber: number;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogEpisodeDocument {
  id: string;
  playlistId: string;
  seasonId: string;
  videoId: string;
  episodeNumber: number;
  title: string;
  description: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}
