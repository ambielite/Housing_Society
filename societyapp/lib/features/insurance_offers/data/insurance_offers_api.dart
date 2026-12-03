import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:http/http.dart' as http;
import 'package:housing_society_app/app/session_manager.dart';

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL');
String get _apiBaseUrl => _configuredApiBaseUrl.isNotEmpty
    ? _configuredApiBaseUrl
    : kIsWeb ? 'http://localhost:5000/api/v1' : 'http://localhost:5000/api/v1';

class InsuranceOffersApi {
  static Future<List<Map<String,dynamic>>> offers(String token) async {
    final data = await _get('/insurance/resident/offers',token);
    return (data as List? ?? const []).whereType<Map<String,dynamic>>().toList();
  }
  static Future<dynamic> _get(String path,String token) async {
    final response=await http.get(Uri.parse('$_apiBaseUrl$path'),headers:{'Authorization':'Bearer $token','Accept':'application/json'}).timeout(const Duration(seconds:20));
    return _decode(response);
  }
  static dynamic _decode(http.Response response) {
    if(response.statusCode==401){SessionManager.expire();throw Exception('Your session has expired. Please sign in again.');}
    dynamic json;
    try{json=jsonDecode(response.body);}catch(_){throw Exception('The server returned an invalid response.');}
    if(response.statusCode<200||response.statusCode>=300)throw Exception(json is Map?json['message']?.toString()??'Could not complete the insurance request.':'Could not complete the insurance request.');
    return json is Map<String,dynamic>?json['data']:json;
  }
}
