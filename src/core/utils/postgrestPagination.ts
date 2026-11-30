export const POSTGREST_PAGE_SIZE = 500;

interface PostgrestPageResponse<T> {
  data: T[] | null;
  error: unknown;
}

interface RangeCapableQuery<T> extends PromiseLike<PostgrestPageResponse<T>> {
  order?: (column: string, options?: { ascending?: boolean }) => RangeCapableQuery<T>;
  range?: (from: number, to: number) => PromiseLike<PostgrestPageResponse<T>>;
}

/**
 * Paginates a PostgREST table/view select via explicit `.range(from, to)` windows
 * strictly below `max_rows = 1000` (`supabase/config.toml`) so growing tables
 * never silently truncate past 1,000 rows.
 */
export async function fetchAllPostgrestPages<T>(
  buildQuery: () => RangeCapableQuery<T>,
  pageSize: number = POSTGREST_PAGE_SIZE,
  maxPages: number = 100,
  tieBreakerColumn?: string,
): Promise<T[]> {
  const safePageSize = Math.max(1, Math.min(pageSize, 900));
  const safeMaxPages = Math.max(1, maxPages);
  const collected: T[] = [];
  let offset = 0;

  for (let page = 0; page < safeMaxPages; page += 1) {
    let query = buildQuery();
    if (tieBreakerColumn && typeof query.order === 'function') {
      query = query.order(tieBreakerColumn, { ascending: true });
    }
    if (typeof query.range !== 'function') {
      const singlePass = await query;
      if (singlePass.error) throw singlePass.error;
      return Array.isArray(singlePass.data) ? singlePass.data : [];
    }

    const from = offset;
    const to = offset + safePageSize - 1;
    const { data, error } = await query.range(from, to);
    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    collected.push(...rows);
    if (rows.length < safePageSize) {
      break;
    }
    offset += rows.length;
  }

  return collected;
}

export async function fetchInChunks<TItem, TRow>(
  items: readonly TItem[],
  fetchChunk: (chunk: TItem[]) => Promise<TRow[]>,
  chunkSize = 200,
): Promise<TRow[]> {
  if (items.length === 0) return [];
  const safeChunkSize = Math.max(1, chunkSize);
  const results: TRow[] = [];
  for (let idx = 0; idx < items.length; idx += safeChunkSize) {
    const slice = items.slice(idx, idx + safeChunkSize);
    const chunkRows = await fetchChunk(slice);
    results.push(...chunkRows);
  }
  return results;
}
