
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStorage {
  TokenStorage._();

  static const FlutterSecureStorage _storage =
      FlutterSecureStorage();

  static const String _accessTokenKey = 'access_token';
  static const String _refreshTokenKey = 'refresh_token';
  static Future<void> _pendingOperations = Future<void>.value();

  static Future<T> _serialize<T>(Future<T> Function() operation) {
    final result = _pendingOperations.then<T>((_) => operation());
    _pendingOperations = result.then<void>(
      (_) {},
      onError: (Object _, StackTrace _) {},
    );
    return result;
  }

  static Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) => _serialize(() async {
    await Future.wait([
      _storage.write(key: _accessTokenKey, value: accessToken),
      _storage.write(key: _refreshTokenKey, value: refreshToken),
    ]);
  });

  static Future<String?> getAccessToken() =>
      _serialize(() => _storage.read(key: _accessTokenKey));

  static Future<String?> getRefreshToken() =>
      _serialize(() => _storage.read(key: _refreshTokenKey));

  static Future<void> clearTokens() => _serialize(() async {
    await Future.wait([
      _storage.delete(key: _accessTokenKey),
      _storage.delete(key: _refreshTokenKey),
    ]);
  });
}
