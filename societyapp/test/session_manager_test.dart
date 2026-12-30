import 'package:flutter_test/flutter_test.dart';
import 'package:housing_society_app/app/session_manager.dart';

void main() {
  setUp(SessionManager.sessionStarted);

  test('logout invalidates the current session generation once', () {
    final generation = SessionManager.generation;

    expect(SessionManager.beginLogout(), isTrue);
    expect(SessionManager.beginLogout(), isFalse);
    expect(SessionManager.logoutRequested, isTrue);
    expect(SessionManager.isCurrentGeneration(generation), isFalse);
  });

  test('a new login starts a fresh session generation', () {
    SessionManager.beginLogout();
    final loggedOutGeneration = SessionManager.generation;

    SessionManager.sessionStarted();

    expect(SessionManager.logoutRequested, isFalse);
    expect(SessionManager.generation, greaterThan(loggedOutGeneration));
    expect(
      SessionManager.isCurrentGeneration(SessionManager.generation),
      isTrue,
    );
  });

  test('session expiry publishes one event', () async {
    var expiredEvents = 0;
    final subscription = SessionManager.onExpired.listen((_) {
      expiredEvents++;
    });

    SessionManager.expire();
    SessionManager.expire();
    await Future<void>.delayed(Duration.zero);

    expect(expiredEvents, 1);
    await subscription.cancel();
  });
}
