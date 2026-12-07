import type {
  DateRange,
  InventoryInsights,
  Item,
  ItemInput,
  ItemSortField,
  ItemTagCount,
  ItemUpdateInput,
  LowStock,
  Paginated,
  SortOrder,
} from '../types';
import { apiRequest, periodQuery } from './http';

export interface ListItemsParams {
  page: number;
  pageSize: number;
  search?: string;
  /** Keeps items with any of these tags; empty or missing for all items. */
  tags?: string[];
  /** Server default: id ascending. */
  sort?: ItemSortField;
  order?: SortOrder;
}

export function listItems({
  page,
  pageSize,
  search,
  tags,
  sort,
  order,
}: ListItemsParams): Promise<Paginated<Item>> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) query.set('search', search);
  tags?.forEach((tag) => query.append('tag', tag));
  if (sort) query.set('sort', sort);
  if (order) query.set('order', order);
  return apiRequest(`/items?${query}`);
}

/** @param limit How many of the lowest items to list (server default 5, max 100). */
export function getLowStock(limit?: number): Promise<LowStock> {
  return apiRequest(`/items/low-stock${limit !== undefined ? `?limit=${limit}` : ''}`);
}

/**
 * Stock value, plus the top 3 sellers and in-stock items with no sales over a period.
 * @param scope A number of days up to now, a period (both days included), or nothing for this
 *   calendar month.
 * @param channelIds With a period or nothing: only these channels' sales count as selling; all of
 *   them without. Stock value doesn't depend on channels.
 */
export function getInventoryInsights(
  scope?: number | DateRange,
  channelIds?: number[],
): Promise<InventoryInsights> {
  const query =
    typeof scope === 'number'
      ? `?${new URLSearchParams({ days: String(scope) })}`
      : periodQuery(scope, { channelId: channelIds });
  return apiRequest(`/items/insights${query}`);
}

export function createItem(input: ItemInput): Promise<Item> {
  return apiRequest('/items', { method: 'POST', json: input });
}

export function updateItem(id: number, changes: ItemUpdateInput): Promise<Item> {
  return apiRequest(`/items/${id}`, { method: 'PATCH', json: changes });
}

/** Sets or replaces an item's photo (a JPEG, PNG or WebP of at most 512 KB). */
export function uploadItemPhoto(id: number, image: Blob): Promise<{ photoUrl: string }> {
  return apiRequest(`/items/${id}/photo`, { method: 'PUT', blob: image });
}

export function deleteItemPhoto(id: number): Promise<{ photoUrl: null }> {
  return apiRequest(`/items/${id}/photo`, { method: 'DELETE' });
}

export function deleteItem(id: number): Promise<void> {
  return apiRequest(`/items/${id}`, { method: 'DELETE' });
}

export function bulkDeleteItems(ids: number[]): Promise<{ deleted: number }> {
  return apiRequest('/items/bulk-delete', { method: 'POST', json: { ids } });
}

/** Shows the items on the public profile (true) or hides them (false); skips ids that aren't yours. */
export function bulkSetItemsPublic(ids: number[], isPublic: boolean): Promise<{ updated: number }> {
  return apiRequest('/items/bulk-visibility', { method: 'POST', json: { ids, isPublic } });
}

/** The tags in use on items, most used first. */
export function listItemTags(): Promise<ItemTagCount[]> {
  return apiRequest('/items/tags');
}

/** Renames the tag on every item that has it (merging into an existing tag if the name is taken). */
export function renameItemTag(name: string, newName: string): Promise<ItemTagCount> {
  return apiRequest(`/items/tags?name=${encodeURIComponent(name)}`, {
    method: 'PUT',
    json: { name: newName },
  });
}

/** Removes the tag from every item that has it; the items stay. */
export function deleteItemTag(name: string): Promise<void> {
  return apiRequest(`/items/tags?name=${encodeURIComponent(name)}`, { method: 'DELETE' });
}
