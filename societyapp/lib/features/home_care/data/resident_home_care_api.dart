import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:http/http.dart' as http;

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL');
String get _apiBaseUrl => _configuredApiBaseUrl.isNotEmpty
    ? _configuredApiBaseUrl
    : kIsWeb
    ? 'http://localhost:5000/api/v1'
    : 'http://localhost:5000/api/v1';

class ResidentHomeCareApi {
  static String reportMediaUrl(String id) => '$_apiBaseUrl/home-care/resident/reports/media/$id';
  static Future<dynamic> _request(
    String token,
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('$_apiBaseUrl/home-care/resident$path');
    final headers = <String, String>{
      'Authorization': 'Bearer $token',
      'Accept': 'application/json',
      if (body != null) 'Content-Type': 'application/json',
    };
    final response = await switch (method) {
      'POST' => http.post(uri, headers: headers, body: jsonEncode(body)),
      _ => http.get(uri, headers: headers),
    }.timeout(const Duration(seconds: 25));
    dynamic decoded;
    try {
      decoded = jsonDecode(response.body);
    } catch (_) {
      throw ResidentHomeCareException(
        'The server returned an unreadable response.',
      );
    }
    if (response.statusCode < 200 ||
        response.statusCode >= 300 ||
        decoded is! Map ||
        decoded['success'] != true) {
      final message = decoded is Map
          ? '${decoded['message'] ?? 'Home Care request failed.'}'
          : 'Home Care request failed.';
      throw ResidentHomeCareException(message);
    }
    return decoded['data'];
  }

  static Future<dynamic> _getAbsolute(String token, String path) async {
    final response = await http.get(Uri.parse('$_apiBaseUrl/home-care/resident$path'), headers: {'Authorization': 'Bearer $token', 'Accept': 'application/json'}).timeout(const Duration(seconds: 25));
    final decoded = jsonDecode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300 || decoded is! Map || decoded['success'] != true) {
      throw ResidentHomeCareException(decoded is Map ? '${decoded['message'] ?? 'Home Care request failed.'}' : 'Home Care request failed.');
    }
    return decoded['data'];
  }

  static Future<List<Map<String, dynamic>>> packages(String token) async =>
      _maps(await _request(token, 'GET', '/packages'));
  static Future<Map<String, dynamic>> package(String token, String id) async =>
      _map(await _request(token, 'GET', '/packages/$id'));
  static Future<List<Map<String, dynamic>>> units(String token) async =>
      _maps(await _request(token, 'GET', '/units'));
  static Future<Map<String, dynamic>> createPurchase(
    String token,
    Map<String, dynamic> data,
  ) async => _map(await _request(token, 'POST', '/purchases', body: data));
  static Future<List<Map<String, dynamic>>> purchases(String token) async =>
      _maps(await _request(token, 'GET', '/purchases'));
  static Future<List<Map<String, dynamic>>> serviceRequests(
    String token,
  ) async => _maps(await _request(token, 'GET', '/service-requests'));
  static Future<Map<String, dynamic>> createServiceRequest(
    String token,
    Map<String, dynamic> data,
  ) async =>
      _map(await _request(token, 'POST', '/service-requests', body: data));
  static Future<List<Map<String, dynamic>>> reports(String token) async =>
      _maps(await _getAbsolute(token, '/reports'));

  static List<Map<String, dynamic>> _maps(dynamic value) => value is List
      ? value.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
      : const [];
  static Map<String, dynamic> _map(dynamic value) =>
      value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};
}

class ResidentHomeCareException implements Exception {
  const ResidentHomeCareException(this.message);
  final String message;
  @override
  String toString() => message;
}
