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
  static String? _fcmToken;
  static Future<bool>? _initializationFuture;
  static int _registrationGeneration = 0;
  static Future<void> _deviceApiQueue = Future<void>.value();

  static String get _apiBaseUrl => _configuredApiBaseUrl.isNotEmpty
      ? _configuredApiBaseUrl
      : 'http://localhost:5000/api/v1';

  static Future<bool> initialize() async {
    if (_messaging != null) return true;
    return _initializationFuture ??= _initialize();
  }

  static Future<bool> _initialize() async {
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
      // ignore: deprecated_member_use
      messaging.onTokenRefresh.listen((token) {
        final accessToken = _accessToken;
        final generation = _registrationGeneration;
        if (accessToken == null || token.isEmpty) return;
        _fcmToken = token;
        debugPrint(
          'FCM registration token refreshed for an authenticated user',
        );
        unawaited(_registerFcmToken(accessToken, token, generation));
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
    final generation = ++_registrationGeneration;
    _accessToken = accessToken;
    if (!await initialize()) return;
    if (!_isCurrentRegistration(generation, accessToken)) return;
    try {
      final settings = await _messaging!.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      if (!_isCurrentRegistration(generation, accessToken)) return;
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      await _messaging!.setAutoInitEnabled(true);
      if (!_isCurrentRegistration(generation, accessToken)) return;
      await _messaging!.register();
      // ignore: deprecated_member_use
      final token = await _messaging!.getToken();
      if (!_isCurrentRegistration(generation, accessToken)) return;
      _fcmToken = token;
      debugPrint(
        'FCM registration token available: ${token != null && token.isNotEmpty}',
      );
      if (token != null && token.isNotEmpty) {
        await _registerFcmToken(accessToken, token, generation);
      }
    } catch (error) {
      debugPrint('Push device registration failed: $error');
    }
  }

  static Future<void> unregisterUser(String accessToken) =>
      _unregisterUser(accessToken);

  static Future<void> _unregisterUser(String? accessToken) async {
    _registrationGeneration++;
    _accessToken = null;
    String? token;
    try {
      if (!await initialize()) return;
      // ignore: deprecated_member_use
      token = await _messaging!.getToken() ?? _fcmToken;
      debugPrint('FCM token available for unregister: ${token != null && token.isNotEmpty}');
      if (accessToken != null && accessToken.isNotEmpty &&
          token != null && token.isNotEmpty) {
        await _serializeDeviceApi(() async {
          final response = await http
              .delete(
                Uri.parse('$_apiBaseUrl/resident-dashboard/push-devices'),
                headers: {
                  'Authorization': 'Bearer $accessToken',
                  'Content-Type': 'application/json',
                },
                body: jsonEncode({'token': token}),
              )
              .timeout(const Duration(seconds: 10));
          debugPrint('FCM device unregister returned HTTP ${response.statusCode}');
        });
      }
    } catch (error) {
      debugPrint('Push device unregister failed: $error');
    } finally {
      _fcmToken = null;
      // Always stop FCM auto-registration on logout, even if the backend is
      // unreachable. The DELETE above is attempted before removing this token.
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
    await _unregisterUser(accessToken);
  }

  static bool _isCurrentRegistration(int generation, String accessToken) =>
      generation == _registrationGeneration && _accessToken == accessToken;

  static Future<void> _registerFcmToken(
    String accessToken,
    String token,
    int generation,
  ) async {
    await _serializeDeviceApi(() async {
      if (!_isCurrentRegistration(generation, accessToken)) return;
      debugPrint('Registering FCM device token (value omitted)');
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
              'token': token,
              'identifierType': 'TOKEN',
              'platform': platform,
            }),
          )
          .timeout(const Duration(seconds: 10));
      debugPrint('FCM device registration returned HTTP ${response.statusCode}');
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw Exception(
          'Push device registration returned ${response.statusCode}',
        );
      }
    });
  }

  static Future<void> _serializeDeviceApi(Future<void> Function() operation) {
    final result = _deviceApiQueue.then((_) => operation());
    _deviceApiQueue = result.then<void>(
      (_) {},
      onError: (Object _, StackTrace _) {},
    );
    return result;
  }

  static Future<void> _showForegroundNotification(RemoteMessage message) async {
    // iOS presents the FCM notification directly while foregrounded. Android
    // needs a local notification for equivalent foreground behavior.
    if (defaultTargetPlatform != TargetPlatform.android) return;
    final title =
        message.notification?.title ?? message.data['title']?.toString();
    final body =
        message.notification?.body ?? message.data['message']?.toString();
    if ((title == null || title.isEmpty) && (body == null || body.isEmpty)) {
      return;
    }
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
