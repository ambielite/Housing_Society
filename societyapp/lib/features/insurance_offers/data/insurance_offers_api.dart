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
  static Future<List<Map<String,dynamic>>> requests(String token) async {
    final data = await _get('/insurance/resident/referrals',token);
    return (data as List? ?? const []).whereType<Map<String,dynamic>>().toList();
  }
  static Future<Map<String,dynamic>> requestCallback(String token,String offerId) async =>
      Map<String,dynamic>.from(await _post('/insurance/resident/offers/$offerId/contact-requests',token,{'consentGiven':true}) as Map);
  static Future<void> cancelRequest(String token,String requestId) async =>
      _post('/insurance/resident/referrals/$requestId/cancel',token,{});

  static Future<dynamic> _get(String path,String token) async {
    final response=await http.get(Uri.parse('$_apiBaseUrl$path'),headers:{'Authorization':'Bearer $token','Accept':'application/json'}).timeout(const Duration(seconds:20));
    return _decode(response);
  }
  static Future<dynamic> _post(String path,String token,Map<String,dynamic> body) async {
    final response=await http.post(Uri.parse('$_apiBaseUrl$path'),headers:{'Authorization':'Bearer $token','Content-Type':'application/json','Accept':'application/json'},body:jsonEncode(body)).timeout(const Duration(seconds:20));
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
