import 'package:just_audio/just_audio.dart';

import '../../data/datasources/turkish_bundled_media.g.dart';

const String turkishRemoteMediaOrigin = 'https://bilimyol.uz';
const String _canonicalTurkishPrefix = '/lesson-media/turkish/';
const String _assetTurkishPrefix = 'assets/lesson_media/turkish/';
const String _remoteTurkishPrefix =
    '$turkishRemoteMediaOrigin$_canonicalTurkishPrefix';

class TurkishMediaSource {
  final String? assetPath;
  final String? remoteUrl;

  bool get isRemote => remoteUrl != null;

  const TurkishMediaSource.asset(this.assetPath) : remoteUrl = null;
  const TurkishMediaSource.remote(this.remoteUrl) : assetPath = null;
}

String? _extractTurkishFilename(String rawPath) {
  final trimmed = rawPath.trim();
  if (trimmed.isEmpty || trimmed.contains('..')) return null;
  if (trimmed.startsWith(_canonicalTurkishPrefix)) {
    return trimmed.substring(_canonicalTurkishPrefix.length);
  }
  if (trimmed.startsWith(_assetTurkishPrefix)) {
    return trimmed.substring(_assetTurkishPrefix.length);
  }
  if (trimmed.startsWith(_remoteTurkishPrefix)) {
    return trimmed.substring(_remoteTurkishPrefix.length);
  }
  return null;
}

const String _assetEnglishPrefix = 'assets/lesson_media/english/';

String _resolveBundledAudioAssetPath(String assetPath) {
  if (assetPath.startsWith(_assetEnglishPrefix) && assetPath.endsWith('.wav')) {
    return '${assetPath.substring(0, assetPath.length - 4)}.mp3';
  }
  return assetPath;
}

/// Resolves bundled Turkish media to a Flutter asset and expansion Turkish
/// media to a streaming HTTPS URL on `https://bilimyol.uz/lesson-media/turkish/`.
/// Bundled English `.wav` canonical sources resolve to their compressed `.mp3`
/// mobile assets to keep the release APK compact on 3G networks.
TurkishMediaSource? resolveTurkishMediaSource(String? rawPath) {
  if (rawPath == null) return null;
  final trimmed = rawPath.trim();
  if (trimmed.isEmpty || trimmed.contains('..')) return null;

  final turkishFilename = _extractTurkishFilename(trimmed);
  if (turkishFilename != null) {
    if (turkishFilename.isEmpty || turkishFilename.contains('/')) return null;
    if (turkishBundledMediaFilenames.contains(turkishFilename)) {
      return TurkishMediaSource.asset('$_assetTurkishPrefix$turkishFilename');
    }
    return TurkishMediaSource.remote('$_remoteTurkishPrefix$turkishFilename');
  }

  if (trimmed.startsWith('/lesson-media/')) {
    return TurkishMediaSource.asset(
      _resolveBundledAudioAssetPath(
        'assets/lesson_media/${trimmed.substring('/lesson-media/'.length)}',
      ),
    );
  }
  if (trimmed.startsWith('assets/lesson_media/')) {
    return TurkishMediaSource.asset(_resolveBundledAudioAssetPath(trimmed));
  }
  return null;
}

Future<({Duration? duration, bool isRemote})> loadTurkishAwareAudio(
  AudioPlayer player,
  String rawPath,
) async {
  final resolved = resolveTurkishMediaSource(rawPath);
  if (resolved == null) {
    throw const FormatException('Invalid audio media path');
  }
  if (resolved.isRemote) {
    final duration = await player.setUrl(resolved.remoteUrl!);
    return (duration: duration, isRemote: true);
  }
  final duration = await player.setAsset(resolved.assetPath!);
  return (duration: duration, isRemote: false);
}
