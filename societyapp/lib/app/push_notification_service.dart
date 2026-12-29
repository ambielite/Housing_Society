import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, debugPrint, kIsWeb;
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;

import 'firebase_options.dart';

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL');
const _androidChannel = AndroidNotificationChannel(
  'subhanivas_notifications',
  'Subhanivas notifications',
  description: 'Updates from your housing society',
  importance: Importance.high,
  playSound: true,
  enableVibration: true,
);

class PushNotificationService {
  PushNotificationService._();

  static final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();
  static FirebaseMessaging? _messaging;
  static String? _accessToken;
  static String? _installationId;
  static bool _initializationAttempted = false;

  static String get _apiBaseUrl => _configuredApiBaseUrl.isNotEmpty
      ? _configuredApiBaseUrl
      : 'http://localhost:5000/api/v1';

  static Future<bool> initialize() async {
    if (_messaging != null) return true;
    if (_initializationAttempted) return false;
    _initializationAttempted = true;
    final options = SubhanivasFirebaseOptions.currentPlatform;
    if (options == null) {
      // Keep sign-in and in-app notifications working until a Firebase app is
      // configured for this Android/iOS bundle.
      return false;
    }
    try {
      await Firebase.initializeApp(options: options);
      final messaging = FirebaseMessaging.instance;
      await messaging.setForegroundNotificationPresentationOptions(
        alert: true,
        badge: true,
        sound: true,
      );
      await _localNotifications.initialize(
        settings: const InitializationSettings(
          android: AndroidInitializationSettings('ic_stat_subhanivas'),
          iOS: DarwinInitializationSettings(
            requestAlertPermission: false,
            requestBadgePermission: false,
            requestSoundPermission: false,
          ),
        ),
      );
      await _localNotifications
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.createNotificationChannel(_androidChannel);
      _messaging = messaging;
      FirebaseMessaging.onMessage.listen(
        _showForegroundNotification,
        onError: (Object error) =>
            debugPrint('Push message listener error: $error'),
      );
      messaging.onRegistered.listen((installationId) {
        _installationId = installationId;
        final accessToken = _accessToken;
        if (accessToken != null) {
          unawaited(_registerInstallationId(accessToken, installationId));
        }
      });
      messaging.onUnregistered.listen((installationId) {
        if (_installationId == installationId) _installationId = null;
      });
      return true;
    } catch (error) {
      debugPrint('Push notifications could not initialize: $error');
      return false;
    }
  }

  static Future<void> registerUser(String accessToken) async {
    if (kIsWeb ||
        (defaultTargetPlatform != TargetPlatform.android &&
            defaultTargetPlatform != TargetPlatform.iOS)) {
      return;
    }
    _accessToken = accessToken;
    if (!await initialize()) return;
    try {
      final settings = await _messaging!.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      await _messaging!.setAutoInitEnabled(true);
      await _messaging!.register();
      final installationId = _installationId;
      if (installationId != null && installationId.isNotEmpty) {
        await _registerInstallationId(accessToken, installationId);
      }
    } catch (error) {
      debugPrint('Push device registration failed: $error');
    }
  }

  static Future<void> unregisterUser(String accessToken) async {
    final installationId = _installationId;
    _accessToken = null;
    _installationId = null;
    try {
      if (installationId != null && installationId.isNotEmpty) {
        await http
            .delete(
              Uri.parse('$_apiBaseUrl/resident-dashboard/push-devices'),
              headers: {
                'Authorization': 'Bearer $accessToken',
                'Content-Type': 'application/json',
              },
              body: jsonEncode({'token': installationId}),
            )
            .timeout(const Duration(seconds: 10));
      }
    } catch (error) {
      debugPrint('Push device unregister failed: $error');
    } finally {
      // Always stop FCM auto-registration on logout, even if the backend is
      // unreachable. Otherwise a newly issued FID could be linked to the
      // session that has already signed out.
      try {
        await _messaging?.unregister();
        await _messaging?.setAutoInitEnabled(false);
      } catch (error) {
        debugPrint('Could not disable push registration on logout: $error');
      }
    }
  }

  static Future<void> unregisterCurrentUser() async {
    final accessToken = _accessToken;
    if (accessToken != null) await unregisterUser(accessToken);
  }

  static Future<void> _registerInstallationId(
    String accessToken,
    String installationId,
  ) async {
    final platform = defaultTargetPlatform == TargetPlatform.iOS
        ? 'ios'
        : 'android';
    final response = await http
        .post(
          Uri.parse('$_apiBaseUrl/resident-dashboard/push-devices'),
          headers: {
            'Authorization': 'Bearer $accessToken',
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'token': installationId,
            'identifierType': 'FID',
            'platform': platform,
          }),
        )
        .timeout(const Duration(seconds: 10));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        'Push device registration returned ${response.statusCode}',
      );
    }
  }

  static Future<void> _showForegroundNotification(RemoteMessage message) async {
    // iOS presents the FCM notification directly while foregrounded. Android
    // needs a local notification for equivalent foreground behavior.
    if (defaultTargetPlatform != TargetPlatform.android) return;
    final title =
        message.notification?.title ?? message.data['title']?.toString();
    final body =
        message.notification?.body ?? message.data['message']?.toString();
    if ((title == null || title.isEmpty) && (body == null || body.isEmpty))
      return;
    final notificationId =
        message.data['notificationId']?.toString() ?? message.messageId ?? '';
    final id = notificationId.hashCode & 0x7fffffff;
    await _localNotifications.show(
      id: id,
      title: title ?? 'Subhanivas',
      body: body ?? 'You have a new notification.',
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          'subhanivas_notifications',
          'Subhanivas notifications',
          channelDescription: 'Updates from your housing society',
          icon: 'ic_stat_subhanivas',
          importance: Importance.high,
          priority: Priority.high,
          playSound: true,
          enableVibration: true,
        ),
      ),
      payload: jsonEncode(message.data),
    );
  }
}
