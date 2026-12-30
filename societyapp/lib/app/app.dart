import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'session_manager.dart';
import '../features/auth/data/auth_api.dart';
import '../features/security_guard/dashboard/screens/security_dashboard_screen.dart';
import '../features/auth/presentation/screens/login_screen.dart';
import '../features/auth/presentation/screens/splash_screen.dart';
import 'theme/app_theme.dart';

final _appNavigatorKey = GlobalKey<NavigatorState>();

class SocietyApp extends StatefulWidget {
  const SocietyApp({super.key});

  @override
  State<SocietyApp> createState() => _SocietyAppState();
}

class _SocietyAppState extends State<SocietyApp> {
  late final StreamSubscription<void> _sessionSubscription;

  @override
  void initState() {
    super.initState();

    _sessionSubscription = SessionManager.onExpired.listen((_) {
      unawaited(AuthApi.logout());
      _appNavigatorKey.currentState?.pushAndRemoveUntil(
        MaterialPageRoute<void>(
          builder: (_) => const LoginScreen(sessionExpired: true),
        ),
        (_) => false,
      );
    });
  }

  Future<void> _finishSplash() async {
    AuthenticatedUser? user;
    final restoreGeneration = SessionManager.generation;

    while (mounted) {
      if (!SessionManager.isCurrentGeneration(restoreGeneration)) return;
      try {
        user = await AuthApi.restoreSession();
        if (!SessionManager.isCurrentGeneration(restoreGeneration)) return;
        break;
      } catch (e) {
        debugPrint('Session restore failed: $e');
        await Future.delayed(const Duration(seconds: 5));
      }
    }

    if (!mounted) return;

    if (user != null) {
      SessionManager.sessionStarted();
    }

    final navigator = _appNavigatorKey.currentState;

    navigator?.pushReplacement(
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 520),
        reverseTransitionDuration: const Duration(milliseconds: 320),
        pageBuilder: (_, animation, secondaryAnimation) {
          if (user != null) {
            return SecurityDashboardScreen(user: user);
          }
          return const LoginScreen();
        },
        transitionsBuilder: (_, animation, secondaryAnimation, child) {
          final eased = CurvedAnimation(
            parent: animation,
            curve: Curves.easeOutCubic,
            reverseCurve: Curves.easeInCubic,
          );

          return FadeTransition(
            opacity: eased,
            child: SlideTransition(
              position: Tween<Offset>(
                begin: const Offset(0, .025),
                end: Offset.zero,
              ).animate(eased),
              child: child,
            ),
          );
        },
      ),
    );
  }

  @override
  void dispose() {
    _sessionSubscription.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _appNavigatorKey,
      title: 'Subhanivas',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      builder: (context, child) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark.copyWith(
          statusBarColor: Colors.transparent,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarDividerColor: Colors.transparent,
          systemNavigationBarContrastEnforced: false,
          systemStatusBarContrastEnforced: false,
          statusBarIconBrightness: Brightness.dark,
          systemNavigationBarIconBrightness: Brightness.dark,
        ),
        child: child ?? const SizedBox.shrink(),
      ),
      home: SplashScreen(onFinished: _finishSplash),
    );
  }
}
