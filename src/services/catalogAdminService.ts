import {
  deleteAdminCatalogItem,
  listAdminCatalog,
  saveAdminCatalogItem,
  type AdminCatalogCollection,
} from './adminService';

export function createCatalogAdminService(collection: AdminCatalogCollection) {
  return {
    list: (pageToken?: string) => listAdminCatalog({ collection, pageToken }),
    save: (id: string, data: Record<string, unknown>) => saveAdminCatalogItem({ collection, id, data }),
    remove: (id: string) => deleteAdminCatalogItem({ collection, id }),
  };
}
