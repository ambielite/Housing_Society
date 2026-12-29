import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;
import 'package:flutter/services.dart';

import 'app/app.dart';
import 'app/push_notification_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  if (!kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS)) {
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  }

  // Start app immediately.
  runApp(const SocietyApp());

  // Initialize Firebase without blocking app startup.
  unawaited(() async {
    try {
      await PushNotificationService.initialize();
      debugPrint('Firebase initialization completed');
    } catch (error) {
      debugPrint('Firebase initialization failed: $error');
    }
  }());
}
