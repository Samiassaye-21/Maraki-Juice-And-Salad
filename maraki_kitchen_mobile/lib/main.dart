import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'screens/kitchen_pos_screen.dart';
import 'screens/pin_lock_screen.dart';
import 'services/supabase_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await KitchenSupabaseService.init();
  runApp(const MarakiKitchenApp());
}

class MarakiKitchenApp extends StatefulWidget {
  const MarakiKitchenApp({super.key});

  @override
  State<MarakiKitchenApp> createState() => _MarakiKitchenAppState();
}

class _MarakiKitchenAppState extends State<MarakiKitchenApp> {
  bool _isUnlocked = false;
  bool _isAmharic = true;
  bool _isDark = false;
  String _chefPin = '0000';

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final lang = prefs.getString('maraki_language');
    final theme = prefs.getString('maraki_theme');
    final pin = prefs.getString(KitchenSupabaseService.chefPinKey);
    if (!mounted) return;
    setState(() {
      if (lang == 'en') _isAmharic = false;
      if (theme == 'dark') _isDark = true;
      if (pin != null && pin.isNotEmpty) _chefPin = pin;
    });
  }

  Future<void> _toggleLanguage() async {
    final next = !_isAmharic;
    setState(() => _isAmharic = next);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('maraki_language', next ? 'am' : 'en');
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
      title: 'Maraki POS',
      debugShowCheckedModeBanner: false,
      themeMode: ThemeMode.light,
      theme: ThemeData(
        scaffoldBackgroundColor: const Color(0xFFFAFAFA),
        colorScheme: const ColorScheme.light(
          primary: Color(0xFF09090B),
          onPrimary: Colors.white,
          surface: Colors.white,
          onSurface: Color(0xFF09090B),
          outline: Color(0xFFE4E4E7),
        ),
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
            side: const BorderSide(color: Color(0xFFE4E4E7)),
          ),
        ),
        useMaterial3: true,
      ),
      home: _isUnlocked
          ? KitchenPosScreen(
              isAmharic: _isAmharic,
              isDark: _isDark,
              onToggleLanguage: _toggleLanguage,
              onToggleTheme: _toggleTheme,
              onLock: () => setState(() => _isUnlocked = false),
              onChefPinSynced: (pin) {
                if (pin != _chefPin) {
                  setState(() => _chefPin = pin);
                }
              },
            )
          : PinLockScreen(
              expectedPin: _chefPin,
              isAmharic: _isAmharic,
              isDark: _isDark,
              onToggleLanguage: _toggleLanguage,
              onToggleTheme: _toggleTheme,
              onUnlocked: () => setState(() => _isUnlocked = true),
            ),
    );
  }
}

