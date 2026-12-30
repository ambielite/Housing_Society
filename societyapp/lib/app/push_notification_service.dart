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
  static Future<bool>? _initializationFuture;
  static int _registrationGeneration = 0;
  static Future<void> _deviceApiQueue = Future<void>.value();
  static Completer<void>? _registrationCompleter;
  static int? _registrationCompleterGeneration;
  static Completer<String>? _unregisterInstallationIdCompleter;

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
      messaging.onRegistered.listen((installationId) {
        final accessToken = _accessToken;
        final generation = _registrationGeneration;
        final unregisterCompleter = _unregisterInstallationIdCompleter;
        if (accessToken == null) {
          if (unregisterCompleter != null && !unregisterCompleter.isCompleted) {
            unregisterCompleter.complete(installationId);
          }
          return;
        }
        if (installationId.isEmpty ||
            !_isCurrentRegistration(generation, accessToken)) {
          return;
        }
        _installationId = installationId;
        debugPrint('FCM installation ID received for active user');
        unawaited(
          _handleRegisteredInstallationId(
            accessToken,
            installationId,
            generation,
          ),
        );
      });
      messaging.onUnregistered.listen((installationId) {
        if (_installationId == installationId) _installationId = null;
        debugPrint('FCM installation ID unregistered');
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
      final completer = Completer<void>();
      _registrationCompleter = completer;
      _registrationCompleterGeneration = generation;
      await _messaging!.register();
      if (!_isCurrentRegistration(generation, accessToken)) return;
      await completer.future.timeout(const Duration(seconds: 15));
    } catch (error) {
      debugPrint('Push device registration failed: $error');
    } finally {
      if (_registrationCompleterGeneration == generation) {
        _registrationCompleter = null;
        _registrationCompleterGeneration = null;
      }
    }
  }

  static Future<void> unregisterUser(String accessToken) =>
      _unregisterUser(accessToken);

  static Future<void> _unregisterUser(String? accessToken) async {
    _registrationGeneration++;
    _accessToken = null;
    var installationId = _installationId;
    try {
      if (!await initialize()) return;
      if (installationId == null || installationId.isEmpty) {
        final completer = Completer<String>();
        _unregisterInstallationIdCompleter = completer;
        try {
          await _messaging!.register();
          installationId = await completer.future.timeout(
            const Duration(seconds: 15),
          );
        } finally {
          if (identical(_unregisterInstallationIdCompleter, completer)) {
            _unregisterInstallationIdCompleter = null;
          }
        }
      }
      debugPrint(
        'FCM installation ID available for unregister: ${installationId.isNotEmpty}',
      );
      if (accessToken != null && accessToken.isNotEmpty &&
          installationId.isNotEmpty) {
        await _serializeDeviceApi(() async {
          final response = await http
              .delete(
                Uri.parse('$_apiBaseUrl/resident-dashboard/push-devices'),
                headers: {
                  'Authorization': 'Bearer $accessToken',
                  'Content-Type': 'application/json',
                },
                body: jsonEncode({'fid': installationId}),
              )
              .timeout(const Duration(seconds: 10));
          debugPrint('FCM device unregister returned HTTP ${response.statusCode}');
        });
      }
    } catch (error) {
      debugPrint('Push device unregister failed: $error');
    } finally {
      _installationId = null;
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

  static Future<void> _registerInstallationId(
    String accessToken,
    String installationId,
    int generation,
  ) async {
    await _serializeDeviceApi(() async {
      if (!_isCurrentRegistration(generation, accessToken)) return;
      debugPrint('Registering FCM installation ID (value omitted)');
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
              'fid': installationId,
              'identifierType': 'FID',
              'platform': platform,
            }),
          )
          .timeout(const Duration(seconds: 10));
      debugPrint('FCM installation registration returned HTTP ${response.statusCode}');
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw Exception(
          'Push device registration returned ${response.statusCode}',
        );
      }
    });
  }

  static Future<void> _handleRegisteredInstallationId(
    String accessToken,
    String installationId,
    int generation,
  ) async {
    try {
      await _registerInstallationId(accessToken, installationId, generation);
      final completer = _registrationCompleter;
      if (_registrationCompleterGeneration == generation &&
          completer != null &&
          !completer.isCompleted) {
        completer.complete();
      }
    } catch (error, stackTrace) {
      final completer = _registrationCompleter;
      if (_registrationCompleterGeneration == generation &&
          completer != null &&
          !completer.isCompleted) {
        completer.completeError(error, stackTrace);
      }
      debugPrint('Push device registration failed: $error');
    }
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
