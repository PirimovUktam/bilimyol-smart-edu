/// Default PostgREST page size strictly below the server `max_rows = 1000` cap.
const int kPostgrestPageSize = 500;

/// Fetches all rows from a PostgREST table/view using explicit `.range(from, to)`
/// windows so datasets exceeding `max_rows = 1000` are never silently truncated.
Future<List<Map<String, dynamic>>> fetchAllPostgrestPages(
  Future<Object?> Function(int from, int to) fetchPage, {
  int pageSize = kPostgrestPageSize,
  int maxPages = 100,
}) async {
  final safePageSize = pageSize.clamp(1, 999);
  final aggregated = <Map<String, dynamic>>[];

  for (var page = 0; page < maxPages; page++) {
    final from = page * safePageSize;
    final to = from + safePageSize - 1;
    final raw = await fetchPage(from, to);
    if (raw is! List || raw.isEmpty) {
      break;
    }
    var pageRowCount = 0;
    for (final item in raw) {
      if (item is Map) {
        aggregated.add(Map<String, dynamic>.from(item));
      }
      pageRowCount++;
    }
    if (pageRowCount < safePageSize) {
      break;
    }
  }

  return aggregated;
}

/// Splits large `IN (...)` filter lists into safe chunks and paginates each chunk.
Future<List<Map<String, dynamic>>> fetchPostgrestInChunks<T>(
  List<T> items,
  Future<List<Map<String, dynamic>>> Function(List<T> chunk) fetchChunk, {
  int chunkSize = 200,
}) async {
  if (items.isEmpty) return const <Map<String, dynamic>>[];
  final safeChunkSize = chunkSize < 1 ? 200 : chunkSize;
  final out = <Map<String, dynamic>>[];
  for (var i = 0; i < items.length; i += safeChunkSize) {
    final end = (i + safeChunkSize < items.length)
        ? i + safeChunkSize
        : items.length;
    final chunkRows = await fetchChunk(items.sublist(i, end));
    out.addAll(chunkRows);
  }
  return out;
}
