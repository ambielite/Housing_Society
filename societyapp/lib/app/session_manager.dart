import 'dart:async';

class SessionManager {
  SessionManager._();

  static final StreamController<void> _expiredController =
      StreamController<void>.broadcast();
  static bool _logoutRequested = false;
  static int _generation = 0;

  static Stream<void> get onExpired => _expiredController.stream;
  static int get generation => _generation;
  static bool get logoutRequested => _logoutRequested;

  static bool isCurrentGeneration(int generation) =>
      _generation == generation && !_logoutRequested;

  static bool beginLogout() {
    if (_logoutRequested) return false;
    _logoutRequested = true;
    _generation++;
    return true;
  }

  static void expire() {
    if (!beginLogout()) return;
    _expiredController.add(null);
  }

  static void sessionStarted() {
    _logoutRequested = false;
    _generation++;
  }
}
