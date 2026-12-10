import 'dart:ui';

import 'package:flutter/painting.dart';

/// DPR-aware [AssetImage] subclass that caps native RGBA8888 decode width via
/// [TargetImageSize] without upscaling smaller intrinsic assets (`FIX-P2-28`),
/// while preserving `is AssetImage` type compatibility.
class CappedAssetImage extends AssetImage {
  final int maxDecodeWidth;

  const CappedAssetImage(
    super.assetName, {
    required this.maxDecodeWidth,
    super.bundle,
    super.package,
  });

  TargetImageSize resolveTargetSize(int intrinsicWidth, int intrinsicHeight) {
    if (maxDecodeWidth <= 0 || intrinsicWidth <= maxDecodeWidth) {
      return TargetImageSize(width: intrinsicWidth, height: intrinsicHeight);
    }
    return TargetImageSize(width: maxDecodeWidth);
  }

  @override
  ImageStreamCompleter loadImage(
    AssetBundleImageKey key,
    ImageDecoderCallback decode,
  ) {
    return super.loadImage(
      key,
      (ImmutableBuffer buffer, {TargetImageSizeCallback? getTargetSize}) =>
          decode(buffer, getTargetSize: resolveTargetSize),
    );
  }

  @override
  bool operator ==(Object other) {
    if (other.runtimeType != runtimeType) return false;
    return other is CappedAssetImage &&
        other.assetName == assetName &&
        other.bundle == bundle &&
        other.package == package &&
        other.maxDecodeWidth == maxDecodeWidth;
  }

  @override
  int get hashCode => Object.hash(assetName, bundle, package, maxDecodeWidth);
}
