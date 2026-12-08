import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../../../app/theme/app_colors.dart';
import '../../auth/data/auth_api.dart';
import '../../resident/widgets/resident_back_button.dart';
import '../data/resident_home_care_api.dart';
import '../data/inspection_video_source_stub.dart'
    if (dart.library.html) '../data/inspection_video_source_web.dart'
    as inspection_video_source;
import 'package:video_player/video_player.dart';

class ResidentHomeCareScreen extends StatefulWidget {
  const ResidentHomeCareScreen({
    super.key,
    required this.user,
    this.onBack,
    this.onOpenPayments,
  });
  final AuthenticatedUser user;
  final VoidCallback? onBack;
  final VoidCallback? onOpenPayments;

  @override
  State<ResidentHomeCareScreen> createState() => _ResidentHomeCareScreenState();
}

class _ResidentHomeCareScreenState extends State<ResidentHomeCareScreen> {
  List<Map<String, dynamic>> _packages = [];
  List<Map<String, dynamic>> _units = [];
  List<Map<String, dynamic>> _purchases = [];
  List<Map<String, dynamic>> _requests = [];
  List<Map<String, dynamic>> _reports = [];
  bool _loading = true;
  String? _error;
  bool _submitting = false;
  int _tab = 0;
  final Map<String, String> _pendingRequestKeys = {};
  final Map<String, String> _pendingPurchaseKeys = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ResidentHomeCareApi.packages(widget.user.accessToken),
        ResidentHomeCareApi.units(widget.user.accessToken),
        ResidentHomeCareApi.purchases(widget.user.accessToken),
        ResidentHomeCareApi.serviceRequests(widget.user.accessToken),
        ResidentHomeCareApi.reports(widget.user.accessToken),
      ]);
      if (!mounted) return;
      setState(() {
        _packages = results[0];
        _units = results[1];
        _purchases = results[2];
        _requests = results[3];
        _reports = results[4];
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = '$error';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.canvas,
    appBar: AppBar(
      backgroundColor: AppColors.canvas,
      leading: ResidentBackButton(
        onPressed: widget.onBack ?? () => Navigator.of(context).maybePop(),
      ),
      title: const Text('ShubhaNivas Home Care'),
      actions: [
        IconButton(
          onPressed: _loading ? null : _load,
          tooltip: 'Refresh Home Care',
          icon: const Icon(Icons.refresh_rounded),
        ),
      ],
    ),
    body: _loading
        ? const Center(
            child: CircularProgressIndicator(color: AppColors.indigo),
          )
        : _error != null
        ? _errorView()
        : RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
              children: [
                _introCard(),
                const SizedBox(height: 16),
                _tabs(),
                const SizedBox(height: 14),
                if (_tab == 0) ..._packagesView(),
                if (_tab == 1) ..._purchasesView(),
                if (_tab == 2) ..._requestsView(),
                if (_tab == 3) ..._reportsView(),
              ],
            ),
          ),
  );

  Widget _errorView() => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(
            Icons.cloud_off_outlined,
            size: 40,
            color: AppColors.indigo,
          ),
          const SizedBox(height: 10),
          Text(_error!, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            label: const Text('Try again'),
          ),
        ],
      ),
    ),
  );

  Widget _introCard() => Container(
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: const Color(0xFFE2E8F3)),
    ),
    child: const Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Care for your home, wherever you are',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppColors.ink,
          ),
        ),
        SizedBox(height: 7),
        Text(
          'ShubhaNivas Home Care helps you coordinate property checks, maintenance and handover services while you are away.',
          style: TextStyle(height: 1.45, color: Color(0xFF65748D)),
        ),
      ],
    ),
  );

  Widget _tabs() => Container(
    padding: const EdgeInsets.all(5),
    decoration: BoxDecoration(
      color: const Color(0xFFE9ECF3),
      borderRadius: BorderRadius.circular(14),
    ),
    child: SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _tabButton('Packages', 0),
          _tabButton('My Home Care', 1),
          _tabButton('Service requests', 2),
          _tabButton('Inspection reports', 3),
        ],
      ),
    ),
  );

  Widget _tabButton(String label, int index) {
    final selected = _tab == index;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 2),
      child: Material(
        color: selected ? const Color(0xFF1F2937) : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: () => setState(() => _tab = index),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            constraints: const BoxConstraints(minHeight: 42),
            padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
            child: Center(
              child: Text(
                label,
                maxLines: 1,
                softWrap: false,
                style: TextStyle(
                  color: selected ? Colors.white : const Color(0xFF5C667A),
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _reportsView() {
    if (_reports.isEmpty) return [_empty('Published Home Care inspection reports will appear here.')];
    return _reports.map((report) {
      final snapshot = report['report_snapshot'] is Map ? Map<String, dynamic>.from(report['report_snapshot']) : <String, dynamic>{};
      final checklist = snapshot['checklist'] is List ? (snapshot['checklist'] as List).whereType<Map>().toList() : const [];
      final media = snapshot['media'] is List ? (snapshot['media'] as List).whereType<Map>().toList() : const [];
      return Card(
        margin: const EdgeInsets.only(bottom: 12),
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: Color(0xFFE2E8F3))),
        child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${report['service_name'] ?? 'Home Care service'} · Revision ${report['revision'] ?? 1}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: AppColors.ink)),
          const SizedBox(height: 4),
          Text(
            '${report['package_name'] ?? ''}',
            style: const TextStyle(color: AppColors.ink, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 12),
          Text('${report['summary'] ?? ''}', style: const TextStyle(height: 1.4)),
          if ('${report['follow_up_actions'] ?? ''}'.trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            const Text('Recommended follow-up', style: TextStyle(fontWeight: FontWeight.w700)),
            Text('${report['follow_up_actions']}', style: const TextStyle(height: 1.4)),
          ],
          if (checklist.isNotEmpty) ...[
            const SizedBox(height: 12), const Text('Inspection checklist', style: TextStyle(fontWeight: FontWeight.w700)),
            ...checklist.map((item) => Padding(padding: const EdgeInsets.only(top: 6), child: Text('• ${item['label']}: ${item['outcome'] ?? '—'}${'${item['observation'] ?? ''}'.isNotEmpty ? ' — ${item['observation']}' : ''}'))),
          ],
          if (media.isNotEmpty) ...[
            const SizedBox(height: 12), const Text('Photos and videos', style: TextStyle(fontWeight: FontWeight.w700)),
            ...media.map((file) {
              final id = '${file['id'] ?? ''}';
              final url = ResidentHomeCareApi.reportMediaUrl(id);
              if ('${file['mime_type'] ?? ''}'.startsWith('image/')) {
                return Padding(padding: const EdgeInsets.only(top: 8), child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.network(url, headers: {'Authorization': 'Bearer ${widget.user.accessToken}'}, height: 190, width: double.infinity, fit: BoxFit.cover, errorBuilder: (_, _, _) => const Text('Evidence could not be loaded.'))));
              }
              return Padding(
                padding: const EdgeInsets.only(top: 10),
                child: _InspectionVideoEvidence(
                  url: url,
                  token: widget.user.accessToken,
                  title: '${file['caption'] ?? 'Inspection video'}',
                ),
              );
            }),
          ],
          const SizedBox(height: 8),
          Text('Published ${_reportDate(report['submitted_at'])}', style: const TextStyle(fontSize: 12, color: AppColors.ink)),
        ])),
      );
    }).toList();
  }

  String _reportDate(Object? value) {
    final date = DateTime.tryParse('${value ?? ''}')?.toLocal();
    if (date == null) return 'recently';
    return '${date.day}/${date.month}/${date.year}';
  }

  List<Widget> _packagesView() {
    if (_packages.isEmpty)
      return [_empty('No Home Care packages are currently available.')];
    return _packages
        .map(
          (pkg) => Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _packageCard(pkg),
          ),
        )
        .toList();
  }

  Widget _packageCard(Map<String, dynamic> pkg) {
    final options = _maps(pkg['pricingOptions']);
    final image = '${pkg['image_url'] ?? ''}';
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (image.startsWith('https://'))
            Image.network(
              image,
              height: 150,
              width: double.infinity,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => const SizedBox.shrink(),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 15, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${pkg['name'] ?? 'Home Care package'}',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  '${pkg['short_description'] ?? ''}',
                  style: const TextStyle(color: Color(0xFF65748D), height: 1.4),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 7,
                  runSpacing: 6,
                  children: options
                      .map((o) => _pricePill('${o['key']}', o['price']))
                      .toList(),
                ),
                const SizedBox(height: 13),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: () => _showPackage(pkg),
                    icon: const Icon(Icons.info_outline_rounded),
                    label: const Text('View details and choose plan'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _pricePill(String period, dynamic price) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
    decoration: BoxDecoration(
      color: const Color(0xFFF0EFFF),
      borderRadius: BorderRadius.circular(20),
    ),
    child: Text(
      '$period · ${_money(price)}',
      style: const TextStyle(
        color: AppColors.indigo,
        fontSize: 12,
        fontWeight: FontWeight.w700,
      ),
    ),
  );

  Future<void> _showPackage(Map<String, dynamic> item) async {
    try {
      final pkg = await ResidentHomeCareApi.package(
        widget.user.accessToken,
        '${item['id']}',
      );
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (context) => _packageDetailsSheet(pkg),
      );
    } catch (error) {
      _message('$error');
    }
  }

  Widget _packageDetailsSheet(Map<String, dynamic> pkg) {
    final services = _maps(pkg['services']);
    final pricingOptions = _maps(pkg['pricingOptions']);
    final image = '${pkg['image_url'] ?? ''}';
    return SafeArea(
      child: Container(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * .88,
        ),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
        ),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 12, 12),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '${pkg['name'] ?? 'Home Care'}',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 10),
                children: [
                  if (image.startsWith('https://'))
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.network(
                        image,
                        height: 180,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                      ),
                    ),
                  const SizedBox(height: 12),
                  Text(
                    '${pkg['description'] ?? ''}',
                    style: const TextStyle(height: 1.45),
                  ),
                  if (pkg['terms'] != null &&
                      '${pkg['terms']}'.trim().isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Terms',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 5),
                    Text('${pkg['terms']}'),
                  ],
                  const SizedBox(height: 18),
                  const Text(
                    'Included services',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                  ),
                  ...services.map(
                    (service) => ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(
                        Icons.check_circle_outline,
                        color: AppColors.indigo,
                      ),
                      title: Text('${service['name']}'),
                      subtitle: Text(
                        [
                          if ('${service['description'] ?? ''}'.isNotEmpty)
                            '${service['description']}',
                          if (service['visit_frequency'] != null)
                            '${service['visit_frequency']}',
                          if (service['visit_limit'] != null)
                            'Included uses: ${service['visit_limit']}',
                        ].join(' · '),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Available plans',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                  ),
                  ...pricingOptions.map(
                    (option) => ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('${option['key']}'),
                      trailing: Text(
                        _money(option['price']),
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 16),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: _submitting || _units.isEmpty
                      ? null
                      : () {
                          Navigator.pop(context);
                          _confirmPurchase(pkg);
                        },
                  icon: const Icon(Icons.shopping_bag_outlined),
                  label: const Text('Choose a plan'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmPurchase(Map<String, dynamic> pkg) async {
    if (_units.isEmpty) {
      _message('No active property is linked to your resident profile.');
      return;
    }
    final options = _maps(pkg['pricingOptions']);
    String? selectedOption = options.isEmpty ? null : '${options.first['key']}';
    String? selectedUnit = '${_units.first['id']}';
    var termsAccepted =
        pkg['terms'] == null || '${pkg['terms']}'.trim().isEmpty;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Confirm Home Care plan'),
          content: SizedBox(
            width: 440,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${pkg['name']}'),
                  const SizedBox(height: 12),
                  const Text('Property'),
                  DropdownButtonFormField<String>(
                    value: selectedUnit,
                    isExpanded: true,
                    items: _units
                        .map(
                          (unit) => DropdownMenuItem(
                            value: '${unit['id']}',
                            child: Text(
                              '${unit['tower_name'] ?? ''} · ${unit['unit_number'] ?? ''}',
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (value) =>
                        setDialogState(() => selectedUnit = value),
                  ),
                  const SizedBox(height: 12),
                  const Text('Billing option'),
                  DropdownButtonFormField<String>(
                    value: selectedOption,
                    items: options
                        .map(
                          (option) => DropdownMenuItem(
                            value: '${option['key']}',
                            child: Text(
                              '${option['key']} — ${_money(option['price'])}',
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (value) =>
                        setDialogState(() => selectedOption = value),
                  ),
                  const SizedBox(height: 12),
                  _pricePill(
                    'Amount due',
                    options.firstWhere(
                      (x) => '${x['key']}' == selectedOption,
                      orElse: () => options.first,
                    )['price'],
                  ),
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text(
                      'No discount or tax is configured for this plan.',
                      style: TextStyle(fontSize: 12, color: Color(0xFF65748D)),
                    ),
                  ),
                  if (pkg['terms'] != null &&
                      '${pkg['terms']}'.trim().isNotEmpty)
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: termsAccepted,
                      onChanged: (value) =>
                          setDialogState(() => termsAccepted = value == true),
                      title: const Text(
                        'I accept the package terms',
                        style: TextStyle(fontSize: 13),
                      ),
                    ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed:
                  selectedOption == null ||
                      selectedUnit == null ||
                      !termsAccepted
                  ? null
                  : () => Navigator.pop(context, true),
              child: const Text('Create invoice'),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true || selectedOption == null || selectedUnit == null)
      return;
    setState(() => _submitting = true);
    final purchaseKey = '${pkg['id']}:$selectedUnit:$selectedOption';
    try {
      final purchase = await ResidentHomeCareApi.createPurchase(
        widget.user.accessToken,
        {
          'packageId': pkg['id'],
          'billingOption': selectedOption,
          'unitId': selectedUnit,
          'termsAccepted': termsAccepted,
          'idempotencyKey': _pendingPurchaseKeys.putIfAbsent(purchaseKey, _key),
        },
      );
      _pendingPurchaseKeys.remove(purchaseKey);
      if (!mounted) return;
      await _load();
      if (!mounted) return;
      final goToPayments = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Invoice created'),
          content: Text(
            'Invoice ${purchase['invoiceNumber'] ?? purchase['invoice_number'] ?? ''} is now available in Pay Dues. The package activates after payment is confirmed.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Later'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Go to Pay Dues'),
            ),
          ],
        ),
      );
      if (goToPayments == true) widget.onOpenPayments?.call();
    } catch (error) {
      _message('$error');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  List<Widget> _purchasesView() {
    if (_purchases.isEmpty)
      return [
        _empty('Your paid and pending Home Care plans will appear here.'),
      ];
    return _purchases.map((purchase) {
      final status =
          '${purchase['effective_status'] ?? purchase['status'] ?? 'PAYMENT_PENDING'}';
      final invoiceStatus =
          '${purchase['invoice_status'] ?? purchase['invoiceStatus'] ?? ''}';
      final paymentStatus = '${purchase['payment_status'] ?? ''}';
      final active = status == 'ACTIVE' || status == 'PAID_READY';
      final entitlements = _maps(purchase['entitlements']);
      return Card(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(15),
          side: const BorderSide(color: Color(0xFFE2E8F3)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(15),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '${purchase['package_snapshot']?['name'] ?? purchase['package_name'] ?? 'Home Care plan'}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  _statusPill(
                    active
                        ? status
                        : invoiceStatus == 'PAID'
                        ? status
                        : invoiceStatus == 'CANCELLED'
                        ? 'CANCELLED'
                        : paymentStatus == 'FAILED'
                        ? 'PAYMENT FAILED'
                        : paymentStatus == 'CANCELLED'
                        ? 'PAYMENT CANCELLED'
                        : 'PAYMENT DUE',
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '${purchase['tower_name'] ?? ''} · ${purchase['unit_number'] ?? ''}  ·  ${purchase['billing_option'] ?? purchase['billingOption'] ?? ''}',
                style: const TextStyle(color: Color(0xFF65748D)),
              ),
              const SizedBox(height: 5),
              Text(
                'Amount ${_money(purchase['amount'])}  ·  Invoice ${purchase['invoice_number'] ?? purchase['invoiceNumber'] ?? ''}',
              ),
              if (purchase['starts_at'] != null)
                Text('Active since ${_date(purchase['starts_at'])}'),
              if (!active &&
                  (purchase['outstanding_amount'] != null ||
                      purchase['outstandingAmount'] != null))
                Text(
                  'Outstanding ${_money(purchase['outstanding_amount'] ?? purchase['outstandingAmount'])}',
                  style: const TextStyle(color: Color(0xFF9A5B00)),
                ),
              if (active && entitlements.isNotEmpty) ...[
                const Divider(height: 22),
                const Text(
                  'Included services',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                ...entitlements.map(
                  (e) => Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        Expanded(child: Text('${e['name']}')),
                        if (e['visitLimit'] != null)
                          Text(
                            '${max(0, (int.tryParse('${e['visitLimit']}') ?? 0) - (int.tryParse('${e['usedCount']}') ?? 0))} left',
                            style: const TextStyle(
                              color: AppColors.indigo,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _submitting
                      ? null
                      : () => _createRequest(purchase, entitlements),
                  icon: const Icon(Icons.support_agent),
                  label: const Text('Request an included service'),
                ),
              ],
              if (!active && invoiceStatus != 'CANCELLED')
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      onPressed: widget.onOpenPayments,
                      icon: const Icon(Icons.payment_rounded),
                      label: const Text('Pay in Pay Dues'),
                    ),
                  ),
                ),
            ],
          ),
        ),
      );
    }).toList();
  }

  List<Widget> _requestsView() {
    if (_requests.isEmpty) {
      return [
        _empty('Service requests you submit from an active plan will appear here.'),
      ];
    }
    return _requests.map(_serviceRequestCard).toList();
  }

  Widget _serviceRequestCard(Map<String, dynamic> request) {
    final status = '${request['status'] ?? 'PENDING'}'.toUpperCase();
    final preferredDate = request['preferred_visit_date'];
    final preferredTime = '${request['preferred_time'] ?? ''}'.trim();
    final rejectionReason = '${request['rejection_reason'] ?? ''}'.trim();
    final description = '${request['description'] ?? ''}'.trim();

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F3)),
        boxShadow: const [
          BoxShadow(
            color: Color(0x080E1B35),
            blurRadius: 14,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => showDialog<void>(
            context: context,
            builder: (dialogContext) => AlertDialog(
              title: Text('${request['reference'] ?? 'Home Care request'}'),
              content: Text([
                'Package: ${request['package_name'] ?? '—'}',
                'Service: ${request['service_name'] ?? '—'}',
                'Status: ${status.replaceAll('_', ' ')}',
                'Submitted: ${_date(request['created_at'])}',
                if (preferredDate != null)
                  'Preferred visit: ${_date(preferredDate)}${preferredTime.isEmpty ? '' : ' · $preferredTime'}',
                'Request: ${description.isEmpty ? '—' : description}',
                if (status == 'REJECTED' && rejectionReason.isNotEmpty)
                  'Admin feedback: $rejectionReason',
              ].join('\n\n')),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialogContext),
                  child: const Text('Close'),
                ),
              ],
            ),
          ),
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        color: const Color(0xFFF0EEFF),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(
                        Icons.home_repair_service_outlined,
                        color: AppColors.indigo,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          '${request['service_name'] ?? 'Home Care service'}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: AppColors.ink,
                            fontSize: 15,
                            height: 1.25,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _statusPill(status),
                  ],
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 7,
                  runSpacing: 5,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '${request['package_name'] ?? 'Home Care'}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.ink,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
                if (description.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(11),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF7F8FC),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      description,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.ink,
                        fontSize: 13,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
                if (status == 'REJECTED' && rejectionReason.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF1F0),
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: Text(
                      'Admin feedback: $rejectionReason',
                      style: const TextStyle(
                        color: Color(0xFFB42318),
                        fontSize: 12,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: Divider(height: 1, color: Color(0xFFE9EDF4)),
                ),
                Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  children: [
                    _requestMeta(
                      Icons.schedule_rounded,
                      'Submitted ${_date(request['created_at'])}',
                    ),
                    if (preferredDate != null)
                      _requestMeta(
                        Icons.event_outlined,
                        'Visit ${_date(preferredDate)}${preferredTime.isEmpty ? '' : ' · $preferredTime'}',
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _requestMeta(IconData icon, String text) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 15, color: AppColors.ink),
      const SizedBox(width: 5),
      ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 230),
        child: Text(
          text,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(color: AppColors.ink, fontSize: 11),
        ),
      ),
    ],
  );

  Future<void> _createRequest(
    Map<String, dynamic> purchase,
    List<Map<String, dynamic>> entitlements,
  ) async {
    final available = entitlements
        .where(
          (e) =>
              e['visitLimit'] == null ||
              (int.tryParse('${e['usedCount']}') ?? 0) <
                  (int.tryParse('${e['visitLimit']}') ?? 0),
        )
        .toList();
    if (available.isEmpty) {
      _message('No included service uses remain on this plan.');
      return;
    }
    final formKey = GlobalKey<FormState>();
    final description = TextEditingController();
    final time = TextEditingController();
    var entitlement = '${available.first['id']}';
    DateTime? preferredDate;
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Request a Home Care service'),
          content: SizedBox(
            width: 440,
            child: Form(
              key: formKey,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    DropdownButtonFormField<String>(
                      value: entitlement,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Included service',
                      ),
                      items: available
                          .map(
                            (e) => DropdownMenuItem(
                              value: '${e['id']}',
                              child: Text('${e['name']}'),
                            ),
                          )
                          .toList(),
                      onChanged: (v) =>
                          setDialogState(() => entitlement = v ?? entitlement),
                    ),
                    TextFormField(
                      controller: description,
                      minLines: 2,
                      maxLines: 4,
                      maxLength: 2000,
                      decoration: const InputDecoration(
                        labelText: 'What do you need?',
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty)
                          ? 'Describe the request'
                          : null,
                    ),
                    TextFormField(
                      controller: time,
                      maxLength: 80,
                      decoration: const InputDecoration(
                        labelText: 'Preferred time (optional)',
                      ),
                    ),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: context,
                            initialDate: DateTime.now().add(
                              const Duration(days: 1),
                            ),
                            firstDate: DateTime.now(),
                            lastDate: DateTime.now().add(
                              const Duration(days: 365),
                            ),
                          );
                          if (picked != null)
                            setDialogState(() => preferredDate = picked);
                        },
                        icon: const Icon(Icons.calendar_month),
                        label: Text(
                          preferredDate == null
                              ? 'Preferred date (optional)'
                              : _date(preferredDate!.toIso8601String()),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                if (formKey.currentState!.validate())
                  Navigator.pop(context, {
                    'entitlementId': entitlement,
                    'description': description.text.trim(),
                    'preferredTime': time.text.trim(),
                    'preferredVisitDate': preferredDate
                        ?.toIso8601String()
                        .substring(0, 10),
                  });
              },
              child: const Text('Submit request'),
            ),
          ],
        ),
      ),
    );
    description.dispose();
    time.dispose();
    if (result == null) return;
    try {
      setState(() => _submitting = true);
      final response = await ResidentHomeCareApi.createServiceRequest(
        widget.user.accessToken,
        {
          'purchaseId': purchase['id'],
          ...result,
          'idempotencyKey': _pendingRequestKeys.putIfAbsent(
            '${purchase['id']}',
            _key,
          ),
        },
      );
      _pendingRequestKeys.remove('${purchase['id']}');
      await _load();
      if (mounted) _message('Request ${response['reference']} submitted.');
    } catch (error) {
      _message('$error');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Widget _statusPill(String status) {
    final normalized = status.toUpperCase();
    final color = switch (normalized) {
      'ACTIVE' || 'PAID_READY' || 'ACCEPTED' || 'COMPLETED' || 'APPROVED' =>
        const Color(0xFF16804A),
      'REJECTED' || 'CANCELLED' => const Color(0xFFB42318),
      'IN_PROGRESS' || 'ASSIGNED' || 'WORK_SUBMITTED' || 'PUBLISHED' =>
        const Color(0xFF4654C8),
      _ => const Color(0xFF9A6700),
    };
    final background = switch (normalized) {
      'ACTIVE' || 'PAID_READY' || 'ACCEPTED' || 'COMPLETED' || 'APPROVED' =>
        const Color(0xFFE8F6EE),
      'REJECTED' || 'CANCELLED' => const Color(0xFFFFE9E8),
      'IN_PROGRESS' || 'ASSIGNED' || 'WORK_SUBMITTED' || 'PUBLISHED' =>
        const Color(0xFFEEF0FF),
      _ => const Color(0xFFFFF4DD),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        normalized.replaceAll('_', ' '),
        style: TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w800,
          color: color,
        ),
      ),
    );
  }
  Widget _empty(String text) => Container(
    padding: const EdgeInsets.all(24),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
    ),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: const TextStyle(color: Color(0xFF65748D)),
    ),
  );
  void _message(String text) {
    if (mounted)
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  String _money(dynamic value) =>
      '₹${(num.tryParse('$value') ?? 0).toStringAsFixed(2)}';
  String _date(dynamic value) {
    final d = DateTime.tryParse('$value')?.toLocal();
    return d == null
        ? '$value'
        : '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';
  }

  String _key() =>
      'hc-${DateTime.now().microsecondsSinceEpoch}-${Random.secure().nextInt(0x7fffffff)}';
  List<Map<String, dynamic>> _maps(dynamic value) => value is List
      ? value.whereType<Map>().map((x) => Map<String, dynamic>.from(x)).toList()
      : const [];
}

class _InspectionVideoEvidence extends StatefulWidget {
  const _InspectionVideoEvidence({
    required this.url,
    required this.token,
    required this.title,
  });

  final String url;
  final String token;
  final String title;

  @override
  State<_InspectionVideoEvidence> createState() =>
      _InspectionVideoEvidenceState();
}

class _InspectionVideoEvidenceState extends State<_InspectionVideoEvidence> {
  VideoPlayerController? _controller;
  String? _sourceUrl;
  String? _error;

  @override
  void initState() {
    super.initState();
    _initializeVideo();
  }

  Future<void> _initializeVideo() async {
    try {
      final sourceUrl = await inspection_video_source
          .createInspectionVideoSource(widget.url, widget.token);
      if (!mounted) {
        inspection_video_source.releaseInspectionVideoSource(sourceUrl);
        return;
      }
      _sourceUrl = sourceUrl;
      if (!inspection_video_source.usesHtmlVideoElement) {
        final controller = VideoPlayerController.networkUrl(
          Uri.parse(sourceUrl),
          httpHeaders: inspection_video_source.inspectionVideoHeaders(
            widget.token,
          ),
        );
        _controller = controller..addListener(_videoChanged);
        await controller.initialize();
      }
      if (mounted) setState(() {});
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Video could not be loaded: $error');
      }
    }
  }

  void _videoChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    final controller = _controller;
    final sourceUrl = _sourceUrl;
    if (controller != null) {
      controller.removeListener(_videoChanged);
      unawaited(
        controller.dispose().whenComplete(() {
          if (sourceUrl != null) {
            inspection_video_source.releaseInspectionVideoSource(sourceUrl);
          }
        }),
      );
    } else if (sourceUrl != null) {
      inspection_video_source.releaseInspectionVideoSource(sourceUrl);
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return Container(
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: const Color(0xFF111827),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
          child: Row(
            children: [
              const Icon(Icons.video_file_outlined, color: Colors.white70),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  widget.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              _error!,
              style: const TextStyle(color: Colors.white70),
            ),
          )
        else if (controller == null || !controller.value.isInitialized)
          if (inspection_video_source.usesHtmlVideoElement &&
              _sourceUrl != null)
            inspection_video_source.buildInspectionVideoElement(_sourceUrl!)
          else
            const SizedBox(
              height: 180,
              child: Center(
                child: CircularProgressIndicator(color: Colors.white),
              ),
            )
        else ...[
          AspectRatio(
            aspectRatio: controller.value.aspectRatio > 0
                ? controller.value.aspectRatio
                : 16 / 9,
            child: VideoPlayer(controller),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 2, 12, 8),
            child: Row(
              children: [
                IconButton(
                  onPressed: () => controller.value.isPlaying
                      ? controller.pause()
                      : controller.play(),
                  color: Colors.white,
                  tooltip: controller.value.isPlaying ? 'Pause video' : 'Play video',
                  icon: Icon(
                    controller.value.isPlaying
                        ? Icons.pause_rounded
                        : Icons.play_arrow_rounded,
                  ),
                ),
                Expanded(
                  child: VideoProgressIndicator(
                    controller,
                    allowScrubbing: true,
                    colors: const VideoProgressColors(
                      playedColor: AppColors.indigo,
                      bufferedColor: Colors.white38,
                      backgroundColor: Colors.white24,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  _formatVideoPosition(controller.value.position),
                  style: const TextStyle(color: Colors.white70, fontSize: 11),
                ),
              ],
            ),
          ),
        ],
      ],
    ),
    );
  }

  String _formatVideoPosition(Duration value) {
    final minutes = value.inMinutes.remainder(60).toString().padLeft(2, '0');
    final seconds = value.inSeconds.remainder(60).toString().padLeft(2, '0');
    return '${value.inHours > 0 ? '${value.inHours}:' : ''}$minutes:$seconds';
  }
}
