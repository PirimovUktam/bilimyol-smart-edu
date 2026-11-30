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
    final stopwatch = Stopwatch()..start();
    final response = await _inner.send(request).timeout(
      deadline,
      onTimeout: () => throw TimeoutException(
        'Serverdan javob kutish vaqti tugadi (${deadline.inSeconds}s timeout).',
        deadline,
      ),
    );
    final remaining = deadline - stopwatch.elapsed;
    if (remaining <= Duration.zero) {
      unawaited(response.stream.listen((_) {}).cancel().catchError((Object _) {}));
      throw TimeoutException(
        'Server oqimi kutish vaqtidan oshdi (${deadline.inSeconds}s timeout).',
        deadline,
      );
    }

    late final StreamController<List<int>> controller;
    StreamSubscription<List<int>>? subscription;
    Timer? deadlineTimer;

    void cancelTimer() {
      deadlineTimer?.cancel();
      deadlineTimer = null;
    }

    controller = StreamController<List<int>>(
      onListen: () {
        deadlineTimer = Timer(remaining, () {
          final sub = subscription;
          subscription = null;
          if (sub != null) {
            unawaited(sub.cancel().catchError((Object _) {}));
          }
          if (!controller.isClosed) {
            controller.addError(
              TimeoutException(
                'Server oqimi kutish vaqtidan oshdi (${deadline.inSeconds}s timeout).',
                deadline,
              ),
            );
            unawaited(controller.close());
          }
        });

        subscription = response.stream.listen(
          (chunk) {
            if (!controller.isClosed) {
              controller.add(chunk);
            }
          },
          onError: (Object error, StackTrace stackTrace) {
            cancelTimer();
            if (!controller.isClosed) {
              controller.addError(error, stackTrace);
            }
          },
          onDone: () {
            cancelTimer();
            if (!controller.isClosed) {
              unawaited(controller.close());
            }
          },
          cancelOnError: false,
        );
      },
      onPause: () => subscription?.pause(),
      onResume: () => subscription?.resume(),
      onCancel: () {
        cancelTimer();
        final sub = subscription;
        subscription = null;
        return sub?.cancel();
      },
    );

    return http.StreamedResponse(
      controller.stream,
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
