import 'package:flutter/widgets.dart';

/// Shared route observer so media widgets can pause active audio playback
/// whenever another route or modal covers the current screen (`FIX-P1-37`).
final RouteObserver<ModalRoute<void>> appRouteObserver =
    RouteObserver<ModalRoute<void>>();
