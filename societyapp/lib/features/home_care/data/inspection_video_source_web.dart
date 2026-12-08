import 'dart:html' as html;
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;

Future<String> createInspectionVideoSource(String url, String token) async {
  final response = await http.get(
    Uri.parse(url),
    headers: {'Authorization': 'Bearer $token', 'Accept': 'video/*'},
  );
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw Exception('Video request failed (${response.statusCode}).');
  }

  final mimeType = response.headers['content-type']?.split(';').first;
  final blob = html.Blob(
    [response.bodyBytes],
    mimeType == null || mimeType.isEmpty ? null : mimeType,
  );
  return html.Url.createObjectUrlFromBlob(blob);
}

Map<String, String> inspectionVideoHeaders(String token) => const {};

bool get usesHtmlVideoElement => true;

int _nextVideoViewId = 0;

Widget buildInspectionVideoElement(String sourceUrl) =>
    _AuthenticatedInspectionVideoElement(
      key: ValueKey(sourceUrl),
      sourceUrl: sourceUrl,
    );

void releaseInspectionVideoSource(String url) {
  if (url.startsWith('blob:')) html.Url.revokeObjectUrl(url);
}

class _AuthenticatedInspectionVideoElement extends StatefulWidget {
  const _AuthenticatedInspectionVideoElement({
    super.key,
    required this.sourceUrl,
  });

  final String sourceUrl;

  @override
  State<_AuthenticatedInspectionVideoElement> createState() =>
      _AuthenticatedInspectionVideoElementState();
}

class _AuthenticatedInspectionVideoElementState
    extends State<_AuthenticatedInspectionVideoElement> {
  late final String _viewType;

  @override
  void initState() {
    super.initState();
    _viewType = 'resident-inspection-video-${_nextVideoViewId++}';
    ui_web.platformViewRegistry.registerViewFactory(_viewType, (int viewId) {
      return html.VideoElement()
        ..src = widget.sourceUrl
        ..controls = true
        ..preload = 'metadata'
        ..style.width = '100%'
        ..style.height = '100%'
        ..style.objectFit = 'contain'
        ..style.backgroundColor = '#111827';
    });
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 230,
    child: HtmlElementView(viewType: _viewType),
  );
}
