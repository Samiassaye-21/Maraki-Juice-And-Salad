import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'services/supabase_service.dart';
import 'screens/pin_lock_screen.dart';
import 'screens/kitchen_pos_home.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await SupabaseService.initialize();
  } catch (_) {}

  final prefs = await SharedPreferences.getInstance();
  final savedLang = prefs.getString('maraki_language') ?? 'am';
  final savedTheme = prefs.getString('maraki_theme') ?? 'light';

  runApp(MarakiKitchenApp(
    initialLanguage: savedLang,
    initialDark: savedTheme == 'dark',
  ));
}

class MarakiKitchenApp extends StatefulWidget {
  final String initialLanguage;
  final bool initialDark;

  const MarakiKitchenApp({
    super.key,
    this.initialLanguage = 'am',
    this.initialDark = false,
  });

  @override
  State<MarakiKitchenApp> createState() => _MarakiKitchenAppState();
}

class _MarakiKitchenAppState extends State<MarakiKitchenApp> {
  late String _language;
  late bool _isDark;
  bool _isUnlocked = false;

  @override
  void initState() {
    super.initState();
    _language = widget.initialLanguage;
    _isDark = widget.initialDark;
  }

  Future<void> _toggleLanguage() async {
    final next = _language == 'en' ? 'am' : 'en';
    setState(() => _language = next);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('maraki_language', next);
  }

  Future<void> _toggleTheme() async {
    final next = !_isDark;
    setState(() => _isDark = next);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('maraki_theme', next ? 'dark' : 'light');
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Maraki Kitchen POS',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF059669),
          brightness: _isDark ? Brightness.dark : Brightness.light,
        ),
        useMaterial3: true,
      ),
      home: _isUnlocked
          ? KitchenPosHome(
              language: _language,
              isDark: _isDark,
              onToggleLanguage: _toggleLanguage,
              onToggleTheme: _toggleTheme,
              onLogout: () => setState(() => _isUnlocked = false),
            )
          : PinLockScreen(
              language: _language,
              isDark: _isDark,
              onToggleLanguage: _toggleLanguage,
              onToggleTheme: _toggleTheme,
              onUnlocked: () => setState(() => _isUnlocked = true),
            ),
    );
  }
}
