import 'package:flutter/material.dart';
import '../services/supabase_service.dart';
import '../utils/i18n.dart';

class PinLockScreen extends StatefulWidget {
  final String expectedPin;
  final bool isAmharic;
  final bool isDark;
  final VoidCallback onToggleLanguage;
  final VoidCallback onToggleTheme;
  final VoidCallback onUnlocked;

  const PinLockScreen({
    super.key,
    required this.expectedPin,
    required this.isAmharic,
    required this.isDark,
    required this.onToggleLanguage,
    required this.onToggleTheme,
    required this.onUnlocked,
  });

  @override
  State<PinLockScreen> createState() => _PinLockScreenState();
}

class _PinLockScreenState extends State<PinLockScreen> {
  String _pin = '';
  String? _error;

  Future<void> _onDigit(String d) async {
    if (_pin.length >= 4) return;
    setState(() {
      _error = null;
      _pin += d;
    });
    if (_pin.length == 4) {
      final res = await KitchenSupabaseService.pinLogin(_pin);
      if (!mounted) return;
      if (res['ok'] == true ||
          (res['error'] != 'LOCKED' && _pin == widget.expectedPin)) {
        widget.onUnlocked();
      } else {
        setState(() {
          _error = res['error'] == 'LOCKED'
              ? 'Locked (${res['retry_after_sec'] ?? 60}s)'
              : KitchenStrings(widget.isAmharic).wrongPin;
          _pin = '';
        });
      }
    }
  }

  void _onBackspace() {
    if (_pin.isEmpty) return;
    setState(() {
      _error = null;
      _pin = _pin.substring(0, _pin.length - 1);
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = KitchenStrings(widget.isAmharic);
    const isDark = false;
    const bg = Color(0xFFFAFAFA);
    const cardBg = Colors.white;
    const border = Color(0xFFE4E4E7);
    const textMain = Color(0xFF09090B);
    const textSub = Color(0xFF52525B);

    return Scaffold(
      backgroundColor: bg,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 360),
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'MARAKI KITCHEN POS',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 0.8,
                          color: Color(0xFF52525B),
                        ),
                      ),
                      Row(
                        children: [
                          InkWell(
                            onTap: widget.onToggleLanguage,
                            borderRadius: BorderRadius.circular(10),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                widget.isAmharic ? 'አማ' : 'EN',
                                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textMain),
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          InkWell(
                            onTap: widget.onToggleTheme,
                            borderRadius: BorderRadius.circular(10),
                            child: Container(
                              padding: const EdgeInsets.all(7),
                              decoration: BoxDecoration(
                                color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Icon(
                                isDark ? Icons.wb_sunny_rounded : Icons.nightlight_round,
                                size: 16,
                                color: isDark ? Colors.amber : const Color(0xFF475569),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  Container(
                    width: 60,
                    height: 60,
                    decoration: BoxDecoration(
                      color: const Color(0xFF059669).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: const Icon(Icons.restaurant_rounded, color: Color(0xFF059669), size: 30),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    t.chefPinTitle,
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: textMain),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    t.enterPin,
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSub),
                  ),
                  const SizedBox(height: 20),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(4, (idx) {
                      final filled = idx < _pin.length;
                      return Container(
                        margin: const EdgeInsets.symmetric(horizontal: 8),
                        width: 16,
                        height: 16,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: filled
                              ? const Color(0xFF059669)
                              : (isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0)),
                        ),
                      );
                    }),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      style: const TextStyle(color: Color(0xFFE11D48), fontSize: 12, fontWeight: FontWeight.w800),
                    ),
                  ],
                  const SizedBox(height: 20),
                  GridView.count(
                    crossAxisCount: 3,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    childAspectRatio: 1.45,
                    children: [
                      for (final d in ['1', '2', '3', '4', '5', '6', '7', '8', '9'])
                        _PinKey(label: d, isDark: isDark, onTap: () => _onDigit(d)),
                      _PinKey(
                        label: 'C',
                        isDark: isDark,
                        onTap: () => setState(() {
                          _pin = '';
                          _error = null;
                        }),
                      ),
                      _PinKey(label: '0', isDark: isDark, onTap: () => _onDigit('0')),
                      _PinKey(
                        icon: Icons.backspace_outlined,
                        isDark: isDark,
                        onTap: _onBackspace,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PinKey extends StatelessWidget {
  final String? label;
  final IconData? icon;
  final bool isDark;
  final VoidCallback onTap;

  const _PinKey({this.label, this.icon, required this.isDark, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Center(
          child: icon != null
              ? Icon(icon, size: 20, color: isDark ? Colors.white : const Color(0xFF0F172A))
              : Text(
                  label ?? '',
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w900,
                    color: isDark ? Colors.white : const Color(0xFF0F172A),
                  ),
                ),
        ),
      ),
    );
  }
}

