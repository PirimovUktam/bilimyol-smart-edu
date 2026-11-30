import 'dart:async';

import 'package:http/http.dart' as http;

/// Bounded HTTP client wrapper for Supabase PostgREST, GoTrue, and Edge Functions.
///
/// Enforces a 15-second deadline on standard REST/Auth/RPC requests and a
/// 25-second deadline on `/functions/v1/` AI Tutor requests so stalled sockets
/// never freeze mobile screens indefinitely (`FIX-P1-42`).
class TimeoutHttpClient extends http.BaseClient {
  static const Duration defaultTimeout = Duration(seconds: 15);
  static const Duration aiFunctionTimeout = Duration(seconds: 25);

  final http.Client _inner;
  final Duration requestTimeout;
  final Duration functionTimeout;

  TimeoutHttpClient({
    http.Client? inner,
    this.requestTimeout = defaultTimeout,
    this.functionTimeout = aiFunctionTimeout,
  }) : _inner = inner ?? http.Client();

  Duration resolveTimeoutForUri(Uri url) {
    final path = url.path.toLowerCase();
    if (path.contains('/functions/v1/') || path.contains('yolchi-tutor')) {
      return functionTimeout;
    }
    return requestTimeout;
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final deadline = resolveTimeoutForUri(request.url);
    final response = await _inner.send(request).timeout(
      deadline,
      onTimeout: () => throw TimeoutException(
        'Serverdan javob kutish vaqti tugadi (${deadline.inSeconds}s timeout).',
        deadline,
      ),
    );
    final timedStream = response.stream.timeout(
      deadline,
      onTimeout: (sink) {
        sink.addError(
          TimeoutException(
            'Server oqimi kutish vaqtidan oshdi (${deadline.inSeconds}s timeout).',
            deadline,
          ),
        );
        sink.close();
      },
    );
    return http.StreamedResponse(
      timedStream,
      response.statusCode,
      contentLength: response.contentLength,
      request: response.request,
      headers: response.headers,
      isRedirect: response.isRedirect,
      persistentConnection: response.persistentConnection,
      reasonPhrase: response.reasonPhrase,
    );
  }

  @override
  void close() {
    _inner.close();
    super.close();
  }
}
