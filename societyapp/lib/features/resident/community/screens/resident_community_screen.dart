import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/app_colors.dart';
import '../data/resident_community_api.dart';

class ResidentCommunityScreen extends StatefulWidget {
  const ResidentCommunityScreen({
    super.key,
    required this.accessToken,
    required this.onBack,
    this.refreshVersion = 0,
  });

  final String accessToken;
  final VoidCallback onBack;
  final int refreshVersion;

  @override
  State<ResidentCommunityScreen> createState() =>
      _ResidentCommunityScreenState();
}

class _ResidentCommunityScreenState extends State<ResidentCommunityScreen> {
  int _tab = 0;
  bool _loading = true;
  String? _error;
  String _search = '';
  String? _bhk;
  String? _furnishing;
  String? _minPrice;
  String? _maxPrice;
  String? _availableFrom;
  List<Map<String, dynamic>> _properties = [];
  List<Map<String, dynamic>> _ownedUnits = [];
  List<Map<String, dynamic>> _myProperties = [];
  String? _selectedUnitId;
  String _listingType = 'RENT';
  String _propertyType = 'FLAT';
  String _furnishingStatus = 'UNFURNISHED';
  bool _isNegotiable = false;
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _rentController = TextEditingController();
  final _salePriceController = TextEditingController();
  final _depositController = TextEditingController();
  final _areaController = TextEditingController();
  final _availabilityController = TextEditingController();
  final _imagesController = TextEditingController();
  final _amenitiesController = TextEditingController();
  final _termsController = TextEditingController();
  bool _submittingListing = false;

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _rentController.dispose();
    _salePriceController.dispose();
    _depositController.dispose();
    _areaController.dispose();
    _availabilityController.dispose();
    _imagesController.dispose();
    _amenitiesController.dispose();
    _termsController.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ResidentCommunityScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.refreshVersion != oldWidget.refreshVersion) {
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        ResidentCommunityApi.properties(
          widget.accessToken,
          type: _tab == 0 ? 'RENT' : 'SALE',
          search: _search,
          bhk: _bhk,
          furnishing: _furnishing,
          minPrice: _minPrice,
          maxPrice: _maxPrice,
          availableFrom: _availableFrom,
        ),
        ResidentCommunityApi.ownedUnits(widget.accessToken),
        ResidentCommunityApi.myProperties(widget.accessToken),
      ]);
      if (!mounted) return;
      setState(() {
        _properties = results[0];
        _ownedUnits = results[1];
        _myProperties = results[2];
        if (_selectedUnitId == null && _ownedUnits.isNotEmpty) {
          _selectedUnitId = _ownedUnits.first['unit_id']?.toString();
          _areaController.text =
              _ownedUnits.first['carpet_area']?.toString() ?? '';
        }
        _error = null;
      });
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error.toString().replaceFirst('Exception: ', ''),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _value(Map<String, dynamic> data, String key, [String fallback = '']) {
    final value = data[key]?.toString().trim();
    return value == null || value.isEmpty ? fallback : value;
  }

  Map<String, dynamic>? _activeRentListingFor(String? unitId) {
    if (unitId == null) return null;
    for (final listing in _myProperties) {
      final category = _value(listing, 'category').toUpperCase();
      final status = _value(listing, 'status').toUpperCase();
      if (listing['unit_id']?.toString() == unitId &&
          category == 'FOR_RENT' &&
          status != 'REJECTED' &&
          status != 'WITHDRAWN') {
        return listing;
      }
    }
    return null;
  }

  String _money(Object? raw) {
    final value = double.tryParse(raw?.toString() ?? '');
    if (value == null) return 'Price on request';
    return '₹${value.toStringAsFixed(value == value.roundToDouble() ? 0 : 2)}';
  }

  String _formatAvailability(String value) {
    final date = DateTime.tryParse(value);
    if (date == null) return value;
    final local = date.toLocal();
    return '${local.day.toString().padLeft(2, '0')} ${_monthName(local.month)} '
        '${local.year}';
  }

  String _monthName(int month) => const [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ][month - 1];

  Widget _propertyDetailRow(String label, String value) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 112,
          child: Text(label, style: const TextStyle(color: Color(0xFF70809A))),
        ),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.right,
            style: const TextStyle(
              color: Color(0xFF26354C),
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xFFF5F7FB),
    appBar: AppBar(
      backgroundColor: Colors.white,
      title: const Text('Community'),
      leading: IconButton(
        onPressed: widget.onBack,
        icon: const Icon(Icons.arrow_back_rounded),
      ),
    ),
    body: Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _tabButton('For Rent', 0),
                const SizedBox(width: 8),
                _tabButton('For Sale', 1),
                const SizedBox(width: 8),
                _tabButton('My Listings', 2),
                const SizedBox(width: 8),
                _tabButton('List a Flat', 3),
              ],
            ),
          ),
        ),
        if (_tab < 2)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: TextField(
              onChanged: (value) {
                _search = value;
                _load();
              },
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                hintText: 'Search properties',
                suffixIcon: IconButton(
                  onPressed: _openFilters,
                  icon: const Icon(Icons.tune_rounded),
                  tooltip: 'Filter properties',
                ),
                filled: true,
                fillColor: Colors.white,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: const BorderSide(color: Color(0xFFE1E7F0)),
                ),
              ),
            ),
          ),
        Expanded(
          child: _loading && _properties.isEmpty && _ownedUnits.isEmpty
              ? const Center(
                  child: CircularProgressIndicator(color: AppColors.indigo),
                )
              : _error != null && _properties.isEmpty && _ownedUnits.isEmpty
              ? _errorView()
              : RefreshIndicator(
                  color: AppColors.indigo,
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                    children: [
                      if (_error != null) _errorBanner(),
                      if (_tab == 3)
                        _propertySubmissionForm()
                      else if (_tab == 2)
                        ..._myPropertyList()
                      else if (_properties.isEmpty)
                        _empty(
                          'No properties available',
                          'Approved property listings will appear here.',
                        )
                      else
                        ..._properties.map(_propertyCard),
                    ],
                  ),
                ),
        ),
      ],
    ),
  );

  Widget _tabButton(String title, int index) => SizedBox(
    width: 124,
    child: TextButton(
      onPressed: () {
        setState(() => _tab = index);
        _load();
      },
      style: TextButton.styleFrom(
        backgroundColor: _tab == index ? const Color(0xFFEAEFFF) : Colors.white,
        foregroundColor: _tab == index
            ? AppColors.indigo
            : const Color(0xFF60708A),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      child: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
    ),
  );

  Widget _propertySubmissionForm() {
    if (_ownedUnits.isEmpty) {
      return _empty(
        'No owned flat found',
        'No active owner flat is linked to this Resident app account. Ask your society admin to link this login to the resident profile that owns the flat, then refresh this page.',
      );
    }
    final selectedUnit = _ownedUnits.firstWhere(
      (unit) => unit['unit_id']?.toString() == _selectedUnitId,
      orElse: () => <String, dynamic>{},
    );
    final existingRental = _activeRentListingFor(_selectedUnitId);
    final rentListingBlocked = _listingType == 'RENT' && existingRental != null;
    return Card(
      color: Colors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0xFFE2E8F1)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Register your flat',
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 5),
            const Text(
              'Your request is sent to the administrator. Other residents can see it only after it is approved and published.',
              style: TextStyle(color: Color(0xFF65748B)),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              value: _selectedUnitId,
              decoration: const InputDecoration(labelText: 'Your owned flat'),
              items: _ownedUnits
                  .map(
                    (unit) => DropdownMenuItem(
                      value: unit['unit_id']?.toString(),
                      child: Text(
                        '${unit['tower_name'] ?? 'Tower'} · Flat ${unit['unit_number'] ?? ''}',
                      ),
                    ),
                  )
                  .toList(),
              onChanged: (value) => setState(() {
                _selectedUnitId = value;
                final unit = _ownedUnits.firstWhere(
                  (item) => item['unit_id']?.toString() == value,
                  orElse: () => <String, dynamic>{},
                );
                _areaController.text = unit['carpet_area']?.toString() ?? '';
              }),
            ),
            if (rentListingBlocked) ...[
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF4E5),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFF2D5A8)),
                ),
                child: Text(
                  'This flat already has a rent listing (${_value(existingRental!, 'status').replaceAll('_', ' ').toLowerCase()}). You can submit another rent request after the current listing is rejected or withdrawn.',
                  style: const TextStyle(color: Color(0xFF704B18), height: 1.4),
                ),
              ),
            ],
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: _listingType,
              decoration: const InputDecoration(labelText: 'Listing purpose'),
              items: const [
                DropdownMenuItem(value: 'RENT', child: Text('For Rent')),
                DropdownMenuItem(value: 'SALE', child: Text('For Sale')),
              ],
              onChanged: (value) =>
                  setState(() => _listingType = value ?? 'RENT'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _titleController,
              decoration: const InputDecoration(labelText: 'Listing title'),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: _propertyType,
              decoration: const InputDecoration(labelText: 'Property type'),
              items: const [
                DropdownMenuItem(value: 'FLAT', child: Text('Flat')),
                DropdownMenuItem(value: 'APARTMENT', child: Text('Apartment')),
                DropdownMenuItem(value: 'SHOP', child: Text('Shop')),
                DropdownMenuItem(value: 'OFFICE', child: Text('Office')),
                DropdownMenuItem(value: 'OTHER', child: Text('Other')),
              ],
              onChanged: (value) =>
                  setState(() => _propertyType = value ?? 'FLAT'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _areaController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Carpet area (sq.ft)',
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: _furnishingStatus,
              decoration: const InputDecoration(labelText: 'Furnishing'),
              items: const [
                DropdownMenuItem(
                  value: 'UNFURNISHED',
                  child: Text('Unfurnished'),
                ),
                DropdownMenuItem(
                  value: 'SEMI_FURNISHED',
                  child: Text('Semi furnished'),
                ),
                DropdownMenuItem(
                  value: 'FULLY_FURNISHED',
                  child: Text('Fully furnished'),
                ),
              ],
              onChanged: (value) =>
                  setState(() => _furnishingStatus = value ?? 'UNFURNISHED'),
            ),
            const SizedBox(height: 12),
            if (_listingType == 'RENT') ...[
              TextField(
                controller: _rentController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Monthly rent'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _depositController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Security deposit (optional)',
                ),
              ),
            ] else
              TextField(
                controller: _salePriceController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Sale price'),
              ),
            const SizedBox(height: 12),
            TextField(
              controller: _availabilityController,
              readOnly: true,
              onTap: _selectAvailabilityDate,
              decoration: InputDecoration(
                labelText: 'Available from (optional)',
                hintText: 'Select a date',
                suffixIcon: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (_availabilityController.text.isNotEmpty)
                      IconButton(
                        tooltip: 'Clear date',
                        onPressed: () {
                          setState(() => _availabilityController.clear());
                        },
                        icon: const Icon(Icons.close_rounded),
                      ),
                    IconButton(
                      tooltip: 'Choose date',
                      onPressed: _selectAvailabilityDate,
                      icon: const Icon(Icons.calendar_month_outlined),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _descriptionController,
              minLines: 3,
              maxLines: 5,
              decoration: const InputDecoration(labelText: 'Property details'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _imagesController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Photo URLs (comma separated, optional)',
                helperText:
                    'Use HTTPS photo links or society-hosted image paths.',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _amenitiesController,
              decoration: const InputDecoration(
                labelText: 'Amenities (comma separated, optional)',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _termsController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Additional terms (optional)',
              ),
            ),
            if (_listingType == 'SALE')
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _isNegotiable,
                onChanged: (value) =>
                    setState(() => _isNegotiable = value ?? false),
                title: const Text('Price is negotiable'),
              ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _submittingListing || rentListingBlocked
                    ? null
                    : _submitProperty,
                icon: const Icon(Icons.send_rounded),
                label: Text(
                  _submittingListing
                      ? 'Submitting…'
                      : rentListingBlocked
                      ? 'Rent listing already submitted'
                      : 'Submit for admin approval',
                ),
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.indigo,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ),
            if (selectedUnit.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(
                  'Flat ${selectedUnit['unit_number']} · ${selectedUnit['tower_name']}',
                  style: const TextStyle(color: Color(0xFF65748B)),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _submitProperty() async {
    final title = _titleController.text.trim();
    final description = _descriptionController.text.trim();
    final amountText =
        (_listingType == 'RENT' ? _rentController : _salePriceController).text
            .trim();
    if (title.isEmpty ||
        description.isEmpty ||
        _selectedUnitId == null ||
        (double.tryParse(amountText) ?? 0) <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Complete the title, details, owned flat, and a valid price.',
          ),
        ),
      );
      return;
    }
    final availability = _availabilityController.text.trim();
    if (availability.isNotEmpty &&
        !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(availability)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Use YYYY-MM-DD for the availability date.'),
        ),
      );
      return;
    }
    setState(() => _submittingListing = true);
    try {
      final payload = <String, dynamic>{
        'unitId': _selectedUnitId,
        'listingType': _listingType,
        'title': title,
        'description': description,
        'propertyType': _propertyType,
        'carpetArea': double.tryParse(_areaController.text.trim()),
        'furnishingStatus': _furnishingStatus,
        'monthlyRent': _listingType == 'RENT' ? double.parse(amountText) : null,
        'salePrice': _listingType == 'SALE' ? double.parse(amountText) : null,
        'securityDeposit': _listingType == 'RENT'
            ? double.tryParse(_depositController.text.trim())
            : null,
        'availabilityDate': availability.isEmpty ? null : availability,
        'images': _imagesController.text
            .split(RegExp(r'[,\n]'))
            .map((item) => item.trim())
            .where((item) => item.isNotEmpty)
            .toList(),
        'amenities': _amenitiesController.text
            .split(',')
            .map((item) => item.trim())
            .where((item) => item.isNotEmpty)
            .toList(),
        'additionalTerms': _termsController.text.trim(),
        'isNegotiable': _isNegotiable,
      };
      await ResidentCommunityApi.submitProperty(widget.accessToken, payload);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Your property was submitted for admin approval.'),
        ),
      );
      setState(() => _tab = 3);
      await _load();
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(error.toString().replaceFirst('Exception: ', '')),
          ),
        );
    } finally {
      if (mounted) setState(() => _submittingListing = false);
    }
  }

  Future<void> _selectAvailabilityDate() async {
    final today = DateTime.now();
    final firstDate = DateTime(today.year, today.month, today.day);
    final existingDate = DateTime.tryParse(_availabilityController.text.trim());
    final picked = await showDatePicker(
      context: context,
      initialDate: existingDate != null && !existingDate.isBefore(firstDate)
          ? existingDate
          : firstDate,
      firstDate: firstDate,
      lastDate: DateTime(today.year + 10, today.month, today.day),
      helpText: 'Select availability date',
    );
    if (picked == null || !mounted) return;
    setState(() {
      _availabilityController.text =
          '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
    });
  }

  List<Widget> _myPropertyList() {
    if (_myProperties.isEmpty)
      return [
        _empty(
          'No listings submitted',
          'Use “List a Flat” to send your flat for rent or sale to the administrator.',
        ),
      ];
    return _myProperties
        .map(
          (listing) => Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFE2E8F1)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        _value(listing, 'title'),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 16,
                        ),
                      ),
                    ),
                    _chip(
                      _value(
                        listing,
                        'status',
                        'PENDING_APPROVAL',
                      ).replaceAll('_', ' '),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  '${_value(listing, 'category') == 'FOR_RENT' ? 'For rent' : 'For sale'} · Flat ${_value(listing, 'unit_number')} · ${_value(listing, 'tower_name')}',
                ),
                if (_value(listing, 'moderation_note').isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      _value(listing, 'moderation_note'),
                      style: const TextStyle(color: Color(0xFF65748B)),
                    ),
                  ),
                const SizedBox(height: 8),
                const Text(
                  'Only you and the society administrator can see this request until it is approved and published.',
                  style: TextStyle(fontSize: 12, color: Color(0xFF65748B)),
                ),
              ],
            ),
          ),
        )
        .toList();
  }

  Future<void> _openFilters() async {
    final minPrice = TextEditingController(text: _minPrice ?? '');
    final maxPrice = TextEditingController(text: _maxPrice ?? '');
    String? bhk = _bhk;
    String? furnishing = _furnishing;
    String? availableFrom = _availableFrom;

    final apply = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('Filter properties'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: bhk,
                  decoration: const InputDecoration(labelText: 'BHK'),
                  items: <String?>[null, '1 BHK', '2 BHK', '3 BHK', '4+ BHK']
                      .map(
                        (value) => DropdownMenuItem<String>(
                          value: value,
                          child: Text(value ?? 'Any'),
                        ),
                      )
                      .toList(),
                  onChanged: (value) => setDialogState(() => bhk = value),
                ),
                DropdownButtonFormField<String>(
                  initialValue: furnishing,
                  decoration: const InputDecoration(labelText: 'Furnishing'),
                  items:
                      <String?>[
                            null,
                            'UNFURNISHED',
                            'SEMI_FURNISHED',
                            'FULLY_FURNISHED',
                          ]
                          .map(
                            (value) => DropdownMenuItem<String>(
                              value: value,
                              child: Text(
                                (value ?? 'Any').replaceAll('_', ' '),
                              ),
                            ),
                          )
                          .toList(),
                  onChanged: (value) =>
                      setDialogState(() => furnishing = value),
                ),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: minPrice,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Min price',
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: maxPrice,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Max price',
                        ),
                      ),
                    ),
                  ],
                ),
                TextButton.icon(
                  onPressed: () async {
                    final date = await showDatePicker(
                      context: dialogContext,
                      initialDate: DateTime.now(),
                      firstDate: DateTime.now(),
                      lastDate: DateTime.now().add(const Duration(days: 3650)),
                    );
                    if (date != null) {
                      setDialogState(() {
                        availableFrom =
                            '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
                      });
                    }
                  },
                  icon: const Icon(Icons.event_outlined),
                  label: Text(
                    availableFrom == null
                        ? 'Availability date'
                        : 'Available by $availableFrom',
                  ),
                ),
                if (availableFrom != null)
                  TextButton(
                    onPressed: () => setDialogState(() => availableFrom = null),
                    child: const Text('Clear availability date'),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () {
                minPrice.clear();
                maxPrice.clear();
                setDialogState(() {
                  bhk = null;
                  furnishing = null;
                  availableFrom = null;
                });
              },
              child: const Text('Clear'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Apply'),
            ),
          ],
        ),
      ),
    );

    if (apply == true && mounted) {
      setState(() {
        _bhk = bhk;
        _furnishing = furnishing;
        _minPrice = minPrice.text.trim();
        _maxPrice = maxPrice.text.trim();
        _availableFrom = availableFrom;
      });
      await _load();
    }
    minPrice.dispose();
    maxPrice.dispose();
  }

  Widget _propertyCard(Map<String, dynamic> property) {
    final category = _value(property, 'category');
    final images = property['images'] is List
        ? property['images'] as List
        : const [];
    final imageUrl = images.isEmpty
        ? ''
        : images.first is String
        ? images.first as String
        : images.first is Map
        ? images.first['url']?.toString() ?? ''
        : '';
    final price = _money(
      category == 'FOR_RENT'
          ? property['monthly_rent']
          : property['sale_price'],
    );

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F1)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (imageUrl.startsWith('http'))
            ClipRRect(
              borderRadius: const BorderRadius.vertical(
                top: Radius.circular(18),
              ),
              child: Image.network(
                imageUrl,
                height: 180,
                width: double.infinity,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => _imagePlaceholder(),
              ),
            )
          else
            _imagePlaceholder(),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        _value(property, 'title', 'Property listing'),
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF18263C),
                        ),
                      ),
                    ),
                    _chip(category == 'FOR_RENT' ? 'RENT' : 'SALE'),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  price,
                  style: const TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w800,
                    color: AppColors.indigo,
                  ),
                ),
                const SizedBox(height: 9),
                Wrap(
                  spacing: 12,
                  runSpacing: 7,
                  children: [
                    if (_value(property, 'bhk').isNotEmpty)
                      _detail(Icons.bed_outlined, _value(property, 'bhk')),
                    if (_value(property, 'carpet_area').isNotEmpty)
                      _detail(
                        Icons.square_foot,
                        '${_value(property, 'carpet_area')} sq.ft',
                      ),
                    if (_value(property, 'furnishing_status').isNotEmpty)
                      _detail(
                        Icons.chair_outlined,
                        _value(property, 'furnishing_status'),
                      ),
                    if (_value(property, 'tower_name').isNotEmpty)
                      _detail(
                        Icons.apartment_outlined,
                        _value(property, 'tower_name'),
                      ),
                    if (_value(property, 'unit_number').isNotEmpty)
                      _detail(
                        Icons.door_front_door_outlined,
                        'Unit ${_value(property, 'unit_number')}',
                      ),
                    if (category == 'FOR_RENT' &&
                        _value(property, 'security_deposit').isNotEmpty)
                      _detail(
                        Icons.payments_outlined,
                        'Deposit ${_money(property['security_deposit'])}',
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  _value(property, 'description'),
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Color(0xFF5F6E85), height: 1.4),
                ),
                TextButton(
                  onPressed: () => _showDetails(property),
                  child: const Text('View full details'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _showDetails(Map<String, dynamic> property) {
    final images = property['images'] is List
        ? property['images'] as List
        : const [];
    final amenities = property['amenities'] is List
        ? property['amenities'] as List
        : const [];
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) => Container(
        height: MediaQuery.of(sheetContext).size.height * .86,
        decoration: const BoxDecoration(
          color: Color(0xFFF7F9FC),
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      _value(property, 'title', 'Property details'),
                      style: const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(sheetContext),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(18, 4, 18, 22),
                children: [
                  if (images.isNotEmpty)
                    SizedBox(
                      height: 190,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: images.map((image) {
                          final url = image is String
                              ? image
                              : image is Map
                              ? image['url']?.toString() ?? ''
                              : '';
                          if (!url.startsWith('http')) {
                            return const SizedBox.shrink();
                          }
                          return Padding(
                            padding: const EdgeInsets.only(right: 10),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(14),
                              child: Image.network(
                                url,
                                width: 270,
                                fit: BoxFit.cover,
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  const SizedBox(height: 12),
                  Text(
                    _money(
                      _value(property, 'category') == 'FOR_RENT'
                          ? property['monthly_rent']
                          : property['sale_price'],
                    ),
                    style: const TextStyle(
                      fontSize: 21,
                      fontWeight: FontWeight.w800,
                      color: AppColors.indigo,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _value(property, 'description'),
                    style: const TextStyle(height: 1.5),
                  ),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFE1E7F0)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 8),
                          child: Text(
                            'Property details',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                        if (_value(property, 'property_type').isNotEmpty)
                          _propertyDetailRow('Property type', _value(property, 'property_type')),
                        if (_value(property, 'bhk').isNotEmpty)
                          _propertyDetailRow('Bedrooms', _value(property, 'bhk')),
                        if (_value(property, 'carpet_area').isNotEmpty)
                          _propertyDetailRow('Area', '${_value(property, 'carpet_area')} sq.ft'),
                        if (_value(property, 'furnishing_status').isNotEmpty)
                          _propertyDetailRow('Furnishing', _value(property, 'furnishing_status')),
                        if (_value(property, 'tower_name').isNotEmpty)
                          _propertyDetailRow('Tower', _value(property, 'tower_name')),
                        if (_value(property, 'unit_number').isNotEmpty)
                          _propertyDetailRow('Flat / unit', _value(property, 'unit_number')),
                        if (_value(property, 'availability_date').isNotEmpty)
                          _propertyDetailRow(
                            'Available from',
                            _formatAvailability(_value(property, 'availability_date')),
                          ),
                        if (_value(property, 'category') == 'FOR_RENT' &&
                            _value(property, 'security_deposit').isNotEmpty)
                          _propertyDetailRow('Security deposit', _money(property['security_deposit'])),
                      ],
                    ),
                  ),
                  if (_value(property, 'owner_name').isNotEmpty ||
                      _value(property, 'owner_mobile').isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFE1E7F0)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Resident contact',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                          if (_value(property, 'owner_name').isNotEmpty) ...[
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                const Icon(Icons.person_outline, size: 19),
                                const SizedBox(width: 9),
                                Expanded(
                                  child: Text(_value(property, 'owner_name')),
                                ),
                              ],
                            ),
                          ],
                          if (_value(property, 'owner_mobile').isNotEmpty) ...[
                            const SizedBox(height: 8),
                            InkWell(
                              onTap: () async {
                                final phone = _value(property, 'owner_mobile');
                                final dialablePhone = phone.replaceAll(RegExp(r'[^0-9+]'), '');
                                if (dialablePhone.isEmpty) return;
                                final launched = await launchUrl(
                                  Uri(scheme: 'tel', path: dialablePhone),
                                  mode: LaunchMode.externalApplication,
                                );
                                if (!launched && mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(content: Text('Could not open the phone dialer.')),
                                  );
                                }
                              },
                              borderRadius: BorderRadius.circular(6),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: 3),
                                child: Row(
                                  children: [
                                    const Icon(Icons.phone_outlined, size: 19, color: AppColors.indigo),
                                    const SizedBox(width: 9),
                                    Expanded(
                                      child: Text(
                                        _value(property, 'owner_mobile'),
                                        style: const TextStyle(
                                          color: AppColors.indigo,
                                          decoration: TextDecoration.underline,
                                          decorationColor: AppColors.indigo,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                  if (amenities.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Amenities',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    Text(amenities.join(' · ')),
                  ],
                  if (_value(property, 'additional_terms').isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Additional terms',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    Text(_value(property, 'additional_terms')),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _imagePlaceholder() => Container(
    height: 130,
    width: double.infinity,
    color: const Color(0xFFEAF0FF),
    child: const Icon(
      Icons.home_work_outlined,
      size: 42,
      color: AppColors.indigo,
    ),
  );

  Widget _chip(String text) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    decoration: BoxDecoration(
      color: const Color(0xFFEAF7F1),
      borderRadius: BorderRadius.circular(20),
    ),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w800,
        color: Color(0xFF16845D),
      ),
    ),
  );

  Widget _detail(IconData icon, String text) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 15, color: AppColors.indigo),
      const SizedBox(width: 4),
      Text(
        text,
        style: const TextStyle(fontSize: 12, color: Color(0xFF5F6E85)),
      ),
    ],
  );

  Widget _empty(String title, String message) => Padding(
    padding: const EdgeInsets.all(32),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(
          Icons.home_work_outlined,
          size: 42,
          color: Color(0xFF8390A5),
        ),
        const SizedBox(height: 12),
        Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(color: Color(0xFF70809A)),
        ),
      ],
    ),
  );

  Widget _errorView() => Center(
    child: Padding(
      padding: const EdgeInsets.all(30),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off_outlined, size: 42),
          Text(_error!, textAlign: TextAlign.center),
          FilledButton(onPressed: _load, child: const Text('Try again')),
        ],
      ),
    ),
  );

  Widget _errorBanner() => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(_error!, style: const TextStyle(color: Colors.red)),
  );
}
