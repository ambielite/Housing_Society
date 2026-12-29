import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;

class SubhanivasFirebaseOptions {
  const SubhanivasFirebaseOptions._();

  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const _senderId = String.fromEnvironment(
    'FIREBASE_MESSAGING_SENDER_ID',
  );
  static const _androidApiKey = String.fromEnvironment(
    'FIREBASE_ANDROID_API_KEY',
  );
  static const _androidAppId = String.fromEnvironment(
    'FIREBASE_ANDROID_APP_ID',
  );
  static const _iosApiKey = String.fromEnvironment('FIREBASE_IOS_API_KEY');
  static const _iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');
  static const _iosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID');

  static FirebaseOptions? get currentPlatform {
    if (kIsWeb || _projectId.isEmpty || _senderId.isEmpty) return null;
    if (defaultTargetPlatform == TargetPlatform.android &&
        _androidApiKey.isNotEmpty &&
        _androidAppId.isNotEmpty) {
      return FirebaseOptions(
        apiKey: _androidApiKey,
        appId: _androidAppId,
        messagingSenderId: _senderId,
        projectId: _projectId,
      );
    }
    if (defaultTargetPlatform == TargetPlatform.iOS &&
        _iosApiKey.isNotEmpty &&
        _iosAppId.isNotEmpty &&
        _iosBundleId.isNotEmpty) {
      return FirebaseOptions(
        apiKey: _iosApiKey,
        appId: _iosAppId,
        messagingSenderId: _senderId,
        projectId: _projectId,
        iosBundleId: _iosBundleId,
      );
    }
    return null;
  }
}
