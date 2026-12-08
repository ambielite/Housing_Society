import 'package:flutter/widgets.dart';

Future<String> createInspectionVideoSource(String url, String token) async =>
    url;

bool get usesHtmlVideoElement => false;

Widget buildInspectionVideoElement(String sourceUrl) => const SizedBox.shrink();

Map<String, String> inspectionVideoHeaders(String token) => {
  'Authorization': 'Bearer $token',
};

void releaseInspectionVideoSource(String url) {}
