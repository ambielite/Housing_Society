import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:http/http.dart' as http;

import '../../../../app/session_manager.dart';

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL');
String get _apiBaseUrl => _configuredApiBaseUrl.isNotEmpty
    ? _configuredApiBaseUrl
    : kIsWeb
    ? 'http://localhost:5000/api/v1'
    : 'http://localhost:5000/api/v1';

class ResidentCommunityApi {
  static Future<List<Map<String, dynamic>>> ownedUnits(String token) async {
    final data = await _request(
      'GET',
      '/community/classifieds/resident/owned-units',
      token,
    );
    return (data as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  static Future<List<Map<String, dynamic>>> myProperties(String token) async {
    final data = await _request(
      'GET',
      '/community/classifieds/resident/my-properties',
      token,
    );
    return (data as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  static Future<void> submitProperty(
    String token,
    Map<String, dynamic> listing,
  ) async => _request(
    'POST',
    '/community/classifieds/resident/my-properties',
    token,
    body: listing,
  );

  static Future<List<Map<String, dynamic>>> properties(
    String token, {
    String? type,
    String? search,
    String? bhk,
    String? furnishing,
    String? minPrice,
    String? maxPrice,
    String? availableFrom,
  }) async {
    final query = <String, String>{
      if (type != null) 'type': type,
      if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      if (bhk != null && bhk.isNotEmpty) 'bhk': bhk,
      if (furnishing != null && furnishing.isNotEmpty) 'furnishing': furnishing,
      if (minPrice != null && minPrice.isNotEmpty) 'minPrice': minPrice,
      if (maxPrice != null && maxPrice.isNotEmpty) 'maxPrice': maxPrice,
      if (availableFrom != null && availableFrom.isNotEmpty)
        'availableFrom': availableFrom,
    };
    final data = await _request(
      'GET',
      '/community/classifieds/resident/properties',
      token,
      query: query,
    );
    return (data as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  static Future<dynamic> _request(
    String method,
    String path,
    String token, {
    Map<String, String>? query,
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('$_apiBaseUrl$path').replace(queryParameters: query);
    final headers = {
      'Authorization': 'Bearer $token',
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    };
    final response =
        await (method == 'GET'
                ? http.get(uri, headers: headers)
                : http.post(uri, headers: headers, body: jsonEncode(body)))
            .timeout(const Duration(seconds: 20));
    if (response.statusCode == 401) {
      SessionManager.expire();
      throw Exception('Your session has expired. Please sign in again.');
    }
    dynamic json;
    try {
      json = jsonDecode(response.body);
    } catch (_) {
      throw Exception('The server returned an invalid response.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        json is Map
            ? json['message']?.toString() ?? 'Could not load Community.'
            : 'Could not load Community.',
      );
    }
    return json is Map<String, dynamic> ? json['data'] : json;
  }
}
