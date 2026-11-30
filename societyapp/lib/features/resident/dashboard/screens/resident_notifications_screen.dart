import 'package:flutter/material.dart';

import '../../../../app/theme/app_colors.dart';
import '../../widgets/resident_back_button.dart';
import '../data/resident_notifications_api.dart';

class ResidentNotificationsScreen extends StatefulWidget {
  const ResidentNotificationsScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<ResidentNotificationsScreen> createState() =>
      _ResidentNotificationsScreenState();
}

class _ResidentNotificationsScreenState
    extends State<ResidentNotificationsScreen> {
  List<ResidentAppNotification> _notifications = const [];
  bool _loading = true;
  bool _working = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_working) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final notifications = await ResidentNotificationsApi.listAll(
        widget.accessToken,
      );
      if (mounted) setState(() => _notifications = notifications);
    } on ResidentNotificationsException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markRead(ResidentAppNotification notification) async {
    if (_working || notification.isRead) return;
    final previous = _notifications;
    setState(() {
      _notifications = _notifications
          .map(
            (item) =>
                item.id == notification.id ? item.copyWith(isRead: true) : item,
          )
          .toList();
      _error = null;
    });
    try {
      await ResidentNotificationsApi.markRead(
        widget.accessToken,
        notification.id,
      );
    } on ResidentNotificationsException catch (error) {
      if (mounted) {
        setState(() {
          _notifications = previous;
          _error = error.message;
        });
      }
    }
  }

  Future<void> _markAllRead() async {
    if (_working || !_notifications.any((item) => !item.isRead)) return;
    final previous = _notifications;
    setState(() {
      _working = true;
      _error = null;
      _notifications = _notifications
          .map((item) => item.copyWith(isRead: true))
          .toList();
    });
    try {
      await ResidentNotificationsApi.markAllRead(widget.accessToken);
    } on ResidentNotificationsException catch (error) {
      if (mounted) {
        setState(() {
          _notifications = previous;
          _error = error.message;
        });
      }
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _clearAll() async {
    if (_working || _notifications.isEmpty) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Clear all notifications?'),
        content: const Text('This removes all notifications from your list.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Clear all'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final previous = _notifications;
    setState(() {
      _working = true;
      _error = null;
      _notifications = const [];
    });
    try {
      await ResidentNotificationsApi.clearAll(widget.accessToken);
    } on ResidentNotificationsException catch (error) {
      if (mounted) {
        setState(() {
          _notifications = previous;
          _error = error.message;
        });
      }
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.canvas,
    appBar: AppBar(
      backgroundColor: AppColors.canvas,
      foregroundColor: AppColors.ink,
      elevation: 0,
      leading: ResidentBackButton(
        onPressed: () => Navigator.of(context).maybePop(),
      ),
      title: const Text('Notifications'),
      actions: [
        IconButton(
          tooltip: 'Refresh notifications',
          onPressed: _working || _loading ? null : _load,
          icon: const Icon(Icons.refresh_rounded),
        ),
      ],
    ),
    body: SafeArea(
      child: RefreshIndicator(
        color: AppColors.indigo,
        onRefresh: _load,
        child: _loading && _notifications.isEmpty
            ? const Center(
                child: CircularProgressIndicator(color: AppColors.indigo),
              )
            : ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${_notifications.where((item) => !item.isRead).length} unread',
                          style: const TextStyle(
                            color: Color(0xFF5B6479),
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed:
                            _working ||
                                !_notifications.any((item) => !item.isRead)
                            ? null
                            : _markAllRead,
                        child: const Text('Mark all as read'),
                      ),
                      const SizedBox(width: 4),
                      OutlinedButton(
                        onPressed: _working || _notifications.isEmpty
                            ? null
                            : _clearAll,
                        child: const Text('Clear all'),
                      ),
                    ],
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    _errorBanner(_error!, _load),
                  ],
                  const SizedBox(height: 10),
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 260),
                    transitionBuilder: (child, animation) => FadeTransition(
                      opacity: animation,
                      child: SlideTransition(
                        position: Tween<Offset>(
                          begin: const Offset(0, .035),
                          end: Offset.zero,
                        ).animate(animation),
                        child: child,
                      ),
                    ),
                    child: _notifications.isEmpty
                        ? _emptyState(key: const ValueKey('empty'))
                        : Column(
                            key: ValueKey(
                              _notifications
                                  .map((item) => '${item.id}:${item.isRead}')
                                  .join('|'),
                            ),
                            children: [
                              for (final notification in _notifications) ...[
                                _notificationCard(notification),
                                const SizedBox(height: 10),
                              ],
                            ],
                          ),
                  ),
                ],
              ),
      ),
    ),
  );

  Widget _notificationCard(
    ResidentAppNotification notification,
  ) => AnimatedContainer(
    duration: const Duration(milliseconds: 220),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: notification.isRead ? const Color(0xFFFAFBFD) : Colors.white,
      border: Border.all(color: const Color(0xFFE7EAF1)),
      borderRadius: BorderRadius.circular(16),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: const Color(0xFFEAF0FF),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Icon(
            notification.referenceType == 'NOTICE'
                ? Icons.campaign_outlined
                : Icons.notifications_active_outlined,
            color: AppColors.indigo,
            size: 19,
          ),
        ),
        const SizedBox(width: 11),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                notification.title,
                style: const TextStyle(
                  color: AppColors.ink,
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 5),
              Text(
                notification.message,
                style: const TextStyle(
                  color: Colors.black,
                  fontSize: 12,
                  height: 1.4,
                ),
              ),
              if (notification.createdAt != null) ...[
                const SizedBox(height: 7),
                Text(
                  'Received ${MaterialLocalizations.of(context).formatMediumDate(notification.createdAt!.toLocal())} · ${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(notification.createdAt!.toLocal()))}',
                  style: const TextStyle(
                    color: Color(0xFF68748A),
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
              const SizedBox(height: 8),
              Text(
                notification.isRead ? 'Read' : 'Unread',
                style: TextStyle(
                  color: notification.isRead
                      ? const Color(0xFF68748A)
                      : AppColors.indigo,
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
        if (!notification.isRead)
          IconButton(
            tooltip: 'Mark as read',
            onPressed: _working ? null : () => _markRead(notification),
            visualDensity: VisualDensity.compact,
            style: IconButton.styleFrom(
              backgroundColor: const Color(0xFFE7F7EE),
              foregroundColor: const Color(0xFF16834A),
            ),
            icon: const Icon(Icons.check_rounded, size: 19),
          )
        else
          const Padding(
            padding: EdgeInsets.all(8),
            child: Icon(
              Icons.check_circle_rounded,
              color: Color(0xFF91C9A8),
              size: 20,
            ),
          ),
      ],
    ),
  );

  Widget _emptyState({Key? key}) => Container(
    key: key,
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 42),
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: const Color(0xFFE7EAF1)),
      borderRadius: BorderRadius.circular(16),
    ),
    child: const Column(
      children: [
        Icon(
          Icons.notifications_none_rounded,
          color: Color(0xFF9AA4B4),
          size: 38,
        ),
        SizedBox(height: 10),
        Text(
          'You’re all caught up',
          style: TextStyle(
            color: AppColors.ink,
            fontWeight: FontWeight.w700,
            fontSize: 14,
          ),
        ),
        SizedBox(height: 4),
        Text(
          'New notifications will appear here.',
          textAlign: TextAlign.center,
          style: TextStyle(color: Color(0xFF68748A), fontSize: 12),
        ),
      ],
    ),
  );

  Widget _errorBanner(String message, VoidCallback retry) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: const Color(0xFFFFF0ED),
      borderRadius: BorderRadius.circular(10),
      border: Border.all(color: const Color(0xFFF4C7C1)),
    ),
    child: Row(
      children: [
        Expanded(
          child: Text(
            message,
            style: const TextStyle(color: Color(0xFF9B2C22), fontSize: 12),
          ),
        ),
        TextButton(onPressed: retry, child: const Text('Retry')),
      ],
    ),
  );
}
