import { createCatalogAdminService } from './catalogAdminService';
import {
  fetchNextPublishedVideos,
  getPublishedVideoById,
  getPublishedVideosByIds,
} from './catalogService';

export const videoService = {
  ...createCatalogAdminService('videos'),
  getPublishedById: getPublishedVideoById,
  getPublishedByIds: getPublishedVideosByIds,
  fetchNextPublished: fetchNextPublishedVideos,
};
