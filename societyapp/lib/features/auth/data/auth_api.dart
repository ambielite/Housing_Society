import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/foundation.dart' show kIsWeb, kReleaseMode;
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:housing_society_app/app/session_manager.dart';
import 'package:housing_society_app/app/push_notification_service.dart';
import 'package:housing_society_app/app/token_storage.dart';

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL');

String get _apiBaseUrl {
  if (_configuredApiBaseUrl.isNotEmpty) return _configuredApiBaseUrl;
  if (kReleaseMode) return '';
  return kIsWeb
      ? 'http://localhost:5000/api/v1'
      : 'http://localhost:5000/api/v1';
}

class AuthenticatedUser {
  const AuthenticatedUser({
    required this.userId,
    required this.name,
    required this.email,
    required this.accessToken,
    required this.roles,
    required this.permissions,
    this.firstName,
    this.lastName,
    this.employeeCode,
    this.phone,
    this.profilePictureUrl,
    this.status,
    this.societyId,
    this.createdAt,
    this.lastLoginAt,
  });

  final String userId;
  final String name;
  final String email;
  final String? firstName;
  final String? lastName;
  final String accessToken;
  final List<String> roles;
  final List<String> permissions;
  final String? employeeCode;
  final String? phone;
  final String? profilePictureUrl;
  final String? status;
  final String? societyId;
  final DateTime? createdAt;
  final DateTime? lastLoginAt;

  AuthenticatedUser copyWith({
    String? name,
    String? email,
    String? firstName,
    String? lastName,
    String? phone,
    String? profilePictureUrl,
  }) => AuthenticatedUser(
    userId: userId,
    name: name ?? this.name,
    email: email ?? this.email,
    accessToken: accessToken,
    roles: roles,
    permissions: permissions,
    firstName: firstName ?? this.firstName,
    lastName: lastName ?? this.lastName,
    employeeCode: employeeCode,
    phone: phone ?? this.phone,
    profilePictureUrl: profilePictureUrl ?? this.profilePictureUrl,
    status: status,
    societyId: societyId,
    createdAt: createdAt,
    lastLoginAt: lastLoginAt,
  );
}

class AuthApi {
  AuthApi._();

  static Future<AuthenticatedUser> login({
    required String email,
    required String password,
    String? securityCode,
    Uint8List? selfieBytes,
    String? selfieMimeType,
  }) async {
    _requireConfiguredApiBaseUrl();
    try {
      final response = await http
          .post(
            Uri.parse('$_apiBaseUrl/auth/login'),
            headers: const {'Content-Type': 'application/json'},
            body: jsonEncode({
              'email': email,
              'password': password,
              'clientType': 'resident_app',
              ...?securityCode == null ? null : {'securityCode': securityCode},
              ...?selfieBytes == null
                  ? null
                  : {
                      'selfieData': base64Encode(selfieBytes),
                      'selfieMimeType': selfieMimeType ?? 'image/jpeg',
                    },
            }),
          )
          // Guard login also performs server-side face recognition. The first
          // request may need to load the models before processing both images.
          .timeout(const Duration(seconds: 90));
      final body = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw AuthException(
          body['message'] as String? ?? 'Sign in failed. Please try again.',
        );
      }

	final data = body['data'] as Map<String, dynamic>?;
	final user = data?['user'] as Map<String, dynamic>?;
	final token = data?['accessToken'] as String?;
	final refreshToken = data?['refreshToken'] as String?;

	if (user == null ||
	    token == null ||
	    token.isEmpty ||
	    refreshToken == null ||
	    refreshToken.isEmpty) {
	  throw const AuthException(
	    'The server returned an unexpected authentication response.',
	  );
	}

	await TokenStorage.saveTokens(
	  accessToken: token,
	  refreshToken: refreshToken,
	);






      final firstName = (user['first_name'] ?? user['firstName'] ?? '')
          .toString();
      final lastName = (user['last_name'] ?? user['lastName'] ?? '').toString();
      final fullName = '$firstName $lastName'.trim();

      return AuthenticatedUser(
        userId: (user['id'] ?? '').toString(),
        name: fullName.isEmpty ? email : fullName,
        email: (user['email'] ?? email).toString(),
        accessToken: token,
        roles: (user['roles'] as List<dynamic>? ?? const [])
            .map((role) => role.toString())
            .toList(growable: false),
        permissions: (user['permissions'] as List<dynamic>? ?? const [])
            .map((permission) => permission.toString())
            .toList(growable: false),
        firstName: firstName,
        lastName: lastName,
        employeeCode: user['guard_employee_code']?.toString(),
        phone: user['phone']?.toString(),
        profilePictureUrl: user['profile_picture_url']?.toString(),
        status: user['status']?.toString(),
        societyId: user['society_id']?.toString(),
        createdAt: DateTime.tryParse('${user['created_at'] ?? ''}'),
        lastLoginAt: DateTime.tryParse('${user['last_login_at'] ?? ''}'),
      );
    } on AuthException {
      rethrow;
    } on http.ClientException {
      throw const AuthException(
        'Cannot reach the server. Make sure the backend is running and the API address is correct.',
      );
    } on TimeoutException {
      throw const AuthException(
        'The server took too long to respond. Try again.',
      );
    } on FormatException {
      throw const AuthException('The server returned an invalid response.');
    }
  }


  static Future<String>? _refreshInFlight;
  static int? _refreshGeneration;

  static Future<String> refreshAccessToken() {
    final generation = SessionManager.generation;
    if (SessionManager.logoutRequested) {
      return Future<String>.error(
        const AuthException('The session has ended. Please sign in again.'),
      );
    }

    final existing = _refreshInFlight;
    if (existing != null && _refreshGeneration == generation) return existing;

    late final Future<String> request;
    request = _performRefresh(generation).whenComplete(() {
      if (identical(_refreshInFlight, request)) {
        _refreshInFlight = null;
        _refreshGeneration = null;
      }
    });
    _refreshInFlight = request;
    _refreshGeneration = generation;
    return request;
  }

  static Future<String> _performRefresh(int generation) async {
    if (!SessionManager.isCurrentGeneration(generation)) {
      throw const AuthException('The session has ended. Please sign in again.');
    }
    final refreshToken = await TokenStorage.getRefreshToken();
    if (!SessionManager.isCurrentGeneration(generation)) {
      throw const AuthException('The session has ended. Please sign in again.');
    }

    if (refreshToken == null || refreshToken.isEmpty) {
      await TokenStorage.clearTokens();
      SessionManager.expire();
      throw const AuthException('Refresh token not found.');
    }

    _requireConfiguredApiBaseUrl();

    try {
      final response = await http
          .post(
            Uri.parse('$_apiBaseUrl/auth/refresh'),
            headers: const {'Content-Type': 'application/json'},
            body: jsonEncode({'refreshToken': refreshToken}),
          )
          .timeout(const Duration(seconds: 20));

      final body = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;

      if (response.statusCode == 401 || response.statusCode == 403) {
        await TokenStorage.clearTokens();
        SessionManager.expire();
        throw AuthException(
          body['message'] as String? ?? 'Your session has expired.',
        );
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw AuthException(
          body['message'] as String? ?? 'Token refresh failed.',
        );
      }

      final data = body['data'] as Map<String, dynamic>?;
      final accessToken = data?['accessToken'] as String?;
      final newRefreshToken = data?['refreshToken'] as String?;

      if (accessToken == null ||
          accessToken.isEmpty ||
          newRefreshToken == null ||
          newRefreshToken.isEmpty) {
        throw const AuthException('Invalid refresh response.');
      }

      final storedRefreshToken = await TokenStorage.getRefreshToken();
      if (!SessionManager.isCurrentGeneration(generation) ||
          storedRefreshToken != refreshToken) {
        throw const AuthException('The session has ended. Please sign in again.');
      }

      await TokenStorage.saveTokens(
        accessToken: accessToken,
        refreshToken: newRefreshToken,
      );

      return accessToken;
    } on AuthException {
      rethrow;
    } on http.ClientException {
      throw const AuthException('Cannot reach the server. Try again.');
    } on TimeoutException {
      throw const AuthException('Token refresh timed out. Try again.');
    } on FormatException {
      throw const AuthException('Invalid server response.');
    }
  }

  static Future<void>? _logoutInFlight;
  static int? _logoutCompletedGeneration;

  static Future<void> logout() {
    final existing = _logoutInFlight;
    if (existing != null) return existing;
    SessionManager.beginLogout();
    final generation = SessionManager.generation;
    if (_logoutCompletedGeneration == generation) return Future<void>.value();

    late final Future<void> request;
    request = _performLogout().whenComplete(() {
      if (identical(_logoutInFlight, request)) {
        _logoutInFlight = null;
        _logoutCompletedGeneration = generation;
      }
    });
    _logoutInFlight = request;
    return request;
  }

  static Future<void> _performLogout() async {
    String? accessToken;
    String? refreshToken;
    try {
      accessToken = await TokenStorage.getAccessToken();
      refreshToken = await TokenStorage.getRefreshToken();
    } catch (_) {
      // Push cleanup may still use its in-memory registration token.
    }

    try {
      await TokenStorage.clearTokens();
    } catch (_) {
      // Continue with remote cleanup; retry local clearing in finally.
    }

    final operations = <Future<void>>[
      () async {
        try {
          final cleanup = accessToken != null && accessToken.isNotEmpty
              ? PushNotificationService.unregisterUser(accessToken)
              : PushNotificationService.unregisterCurrentUser();
          await cleanup.timeout(const Duration(seconds: 8));
        } catch (_) {
          // Push cleanup must never hold up local logout or navigation.
        }
      }(),
    ];
    if (refreshToken != null && refreshToken.isNotEmpty) {
      operations.add(() async {
        try {
          await _post('/auth/logout', {
            'refreshToken': refreshToken,
          }).timeout(const Duration(seconds: 8));
        } catch (_) {
          // Local logout remains complete if the backend is unavailable.
        }
      }());
    }

    try {
      await Future.wait(operations);
    } finally {
      try {
        await TokenStorage.clearTokens();
      } catch (_) {
        // The logout generation still blocks in-process session restoration.
      }
    }
  }


  static Future<AuthenticatedUser?> restoreSession() async {
    final generation = SessionManager.generation;
    if (SessionManager.logoutRequested) return null;
    var accessToken = await TokenStorage.getAccessToken();
    if (!SessionManager.isCurrentGeneration(generation)) return null;

    if (accessToken == null || accessToken.isEmpty) {
      return null;
    }

    try {
      final response = await http.get(
        Uri.parse('$_apiBaseUrl/auth/me'),
        headers: {'Authorization': 'Bearer $accessToken'},
      ).timeout(const Duration(seconds: 20));

      if (response.statusCode == 401) {
        accessToken = await refreshAccessToken();
      } else if (response.statusCode < 200 ||
          response.statusCode >= 300) {
        return null;
      }

      final profileResponse = response.statusCode == 401
          ? await http.get(
              Uri.parse('$_apiBaseUrl/auth/me'),
              headers: {'Authorization': 'Bearer $accessToken'},
            ).timeout(const Duration(seconds: 20))
          : response;
      if (!SessionManager.isCurrentGeneration(generation)) return null;

      if (profileResponse.statusCode < 200 ||
          profileResponse.statusCode >= 300) {
        return null;
      }

      final body = jsonDecode(profileResponse.body) as Map<String, dynamic>;
      final user = body['data'] as Map<String, dynamic>?;

      if (user == null) return null;
      if (!SessionManager.isCurrentGeneration(generation)) return null;

      final firstName = (user['first_name'] ?? user['firstName'] ?? '').toString();
      final lastName = (user['last_name'] ?? user['lastName'] ?? '').toString();

      return AuthenticatedUser(
        userId: (user['id'] ?? '').toString(),
        name: '$firstName $lastName'.trim(),
        email: (user['email'] ?? '').toString(),
        accessToken: accessToken,
        roles: (user['roles'] as List<dynamic>? ?? const [])
            .map((e) => e.toString()).toList(),
        permissions: (user['permissions'] as List<dynamic>? ?? const [])
            .map((e) => e.toString()).toList(),
        firstName: firstName,
        lastName: lastName,
        employeeCode: user['guard_employee_code']?.toString(),
        phone: user['phone']?.toString(),
        profilePictureUrl: user['profile_picture_url']?.toString(),
        status: user['status']?.toString(),
        societyId: user['society_id']?.toString(),
        createdAt: DateTime.tryParse('${user['created_at'] ?? ''}'),
        lastLoginAt: DateTime.tryParse('${user['last_login_at'] ?? ''}'),
      );
    } on AuthException {
      rethrow;
    } on http.ClientException {
      throw const AuthException('Cannot reach the server.');
    } on TimeoutException {
      throw const AuthException('Session restore timed out.');
    } on FormatException {
      throw const AuthException('Invalid server response.');
    }
  }

  static Future<void> changePassword({
    required String accessToken,
    required String currentPassword,
    required String newPassword,
  }) async {
    await _authenticatedPost('/auth/change-password', accessToken, {
      'currentPassword': currentPassword,
      'newPassword': newPassword,
    });
  }

  static Future<void> forgotPassword({required String email}) async {
    await _post('/auth/resident-forgot-password', {'email': email});
  }

  static Future<Map<String, dynamic>> updateResidentProfile({
    required String accessToken,
    required String firstName,
    required String lastName,
    required String email,
    required String phone,
    Uint8List? profilePictureBytes,
    String? profilePictureFileName,
  }) async {
    _requireConfiguredApiBaseUrl();
    try {
      final request = http.MultipartRequest(
        'PATCH',
        Uri.parse('$_apiBaseUrl/users/me/profile'),
      )..headers['Authorization'] = 'Bearer $accessToken';
      request.fields.addAll({
        'firstName': firstName,
        'lastName': lastName,
        'email': email,
        'phone': phone,
      });
      if (profilePictureBytes != null) {
        final extension = (profilePictureFileName ?? '')
            .split('.')
            .last
            .toLowerCase();
        final subtype = switch (extension) {
          'png' => 'png',
          'webp' => 'webp',
          _ => 'jpeg',
        };
        request.files.add(http.MultipartFile.fromBytes(
          'profilePicture',
          profilePictureBytes,
          filename: profilePictureFileName ?? 'profile.jpg',
          contentType: MediaType('image', subtype),
        ));
      }
      // Keep the timeout around both sending the multipart upload and reading
      // the complete response body. Timing out only send() can leave the UI
      // waiting forever if the server accepts the upload but never finishes
      // its response stream.
      final response = await (() async {
        final streamedResponse = await request.send();
        return http.Response.fromStream(streamedResponse);
      })().timeout(const Duration(seconds: 45));
      final body = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode == 401) SessionManager.expire();
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw AuthException(
          body['message'] as String? ?? 'Profile could not be updated.',
        );
      }
      return body['data'] as Map<String, dynamic>? ?? const {};
    } on AuthException {
      rethrow;
    } on http.ClientException {
      throw const AuthException('Cannot reach the server. Try again.');
    } on TimeoutException {
      throw const AuthException(
        'The server took too long to respond. Try again.',
      );
    } on FormatException {
      throw const AuthException('The server returned an invalid response.');
    }
  }

  static Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    await _post('/auth/resident-reset-password', {
      'email': email,
      'otp': otp,
      'newPassword': newPassword,
    });
  }

  static Future<void> _authenticatedPost(
    String path,
    String accessToken,
    Map<String, dynamic> payload,
  ) async {
    await _post(path, payload, accessToken: accessToken);
  }

  static Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> payload, {
    String? accessToken,
  }) async {
    _requireConfiguredApiBaseUrl();

    Future<http.Response> send(String? token) {
      final headers = <String, String>{
        'Content-Type': 'application/json',
      };
      if (token != null) {
        headers['Authorization'] = 'Bearer $token';
      }
      return http.post(
        Uri.parse('$_apiBaseUrl$path'),
        headers: headers,
        body: jsonEncode(payload),
      ).timeout(const Duration(seconds: 20));
    }

    try {
      var response = await send(accessToken);

      if (accessToken != null && response.statusCode == 401) {
        final newAccessToken = await refreshAccessToken();
        response = await send(newAccessToken);
      }

      final body = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;

      if (response.statusCode == 401 && accessToken != null) {
        SessionManager.expire();
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw AuthException(
          body['message'] as String? ?? 'The request could not be completed.',
        );
      }

      return body['data'] as Map<String, dynamic>? ?? const {};
    } on AuthException {
      rethrow;
    } on http.ClientException {
      throw const AuthException('Cannot reach the server. Try again.');
    } on TimeoutException {
      throw const AuthException(
        'The server took too long to respond. Try again.',
      );
    } on FormatException {
      throw const AuthException('The server returned an invalid response.');
    }
  }

	static Future<http.Response> authenticatedRequest({
	  required String accessToken,
	  required Future<http.Response> Function(String token) send,
	}) async {
	  var response = await send(accessToken);

	  if (response.statusCode != 401) {
	    return response;
	  }

	  final newToken = await refreshAccessToken();
	  response = await send(newToken);

	  if (response.statusCode == 401) {
	    await TokenStorage.clearTokens();
	    SessionManager.expire();
	  }

	  return response;
	}



  static void _requireConfiguredApiBaseUrl() {
    if (_apiBaseUrl.isEmpty) {
      throw const AuthException(
        'The app API address is not configured for this release. Please contact support.',
      );
    }
  }
}

class AuthException implements Exception {
  const AuthException(this.message);

  final String message;

  @override
  String toString() => message;
}
