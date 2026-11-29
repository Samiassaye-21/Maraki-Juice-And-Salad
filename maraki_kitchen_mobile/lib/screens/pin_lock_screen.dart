import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/app_translations.dart';
import '../services/supabase_service.dart';

class PinLockScreen extends StatefulWidget {
  final String language;
  final bool isDark;
  final VoidCallback onToggleLanguage;
  final VoidCallback onToggleTheme;
  final VoidCallback onUnlocked;

  const PinLockScreen({
    super.key,
    required this.language,
    required this.isDark,
    required this.onToggleLanguage,
    required this.onToggleTheme,
    required this.onUnlocked,
  });

  @override
  State<PinLockScreen> createState() => _PinLockScreenState();
}

class _PinLockScreenState extends State<PinLockScreen> {
  final TextEditingController _pinCtrl = TextEditingController();
  final FocusNode _pinFocus = FocusNode();
  String _expectedPin = '0000';
  String? _errorMsg;
  bool _obscure = true;

  @override
  void initState() {
    super.initState();
    _loadPin();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _pinFocus.requestFocus();
    });
  }

  @override
  void dispose() {
    _pinCtrl.dispose();
    _pinFocus.dispose();
    super.dispose();
  }

  Future<void> _loadPin() async {
    final pin = await SupabaseService.fetchChefPin();
    if (mounted) {
      setState(() => _expectedPin = pin);
    }
  }

  String tr(String key) => AppTranslations.tr(widget.language, key);

  void _onPinChanged(String val) {
    setState(() => _errorMsg = null);
    if (val == _expectedPin) {
      widget.onUnlocked();
    }
  }

  void _onDigit(String d) {
    if (_pinCtrl.text.length >= 6) return;
    final next = _pinCtrl.text + d;
    _pinCtrl.text = next;
    _pinCtrl.selection = TextSelection.collapsed(offset: next.length);
    _onPinChanged(next);
  }

  void _onBackspace() {
    if (_pinCtrl.text.isEmpty) return;
    final next = _pinCtrl.text.substring(0, _pinCtrl.text.length - 1);
    _pinCtrl.text = next;
    _pinCtrl.selection = TextSelection.collapsed(offset: next.length);
    setState(() => _errorMsg = null);
  }

  void _onClear() {
    _pinCtrl.clear();
    setState(() => _errorMsg = null);
  }

  void _submit() {
    if (_pinCtrl.text.trim() == _expectedPin) {
      widget.onUnlocked();
    } else {
      setState(() {
        _errorMsg = tr('invalidPin');
      });
      _pinCtrl.clear();
      _pinFocus.requestFocus();
    }
  }

  @override
  Widget build(BuildContext context) {
    final bg = widget.isDark ? const Color(0xFF020617) : const Color(0xFFF8FAFC);
    final cardBg = widget.isDark ? const Color(0xFF0F172A) : Colors.white;
    final border = widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    final textPrimary = widget.isDark ? Colors.white : const Color(0xFF0F172A);
    final textSub = widget.isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    return Scaffold(
      backgroundColor: bg,
      body: SafeArea(
        child: Column(
          children: [
            // Top bar with Language & Theme toggles
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(
                          color: const Color(0xFF059669),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(Icons.restaurant, color: Colors.white, size: 20),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'MARAKI',
                        style: TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 17,
                          color: textPrimary,
                        ),
                      ),
                    ],
                  ),
                  Row(
                    children: [
                      InkWell(
                        onTap: widget.onToggleLanguage,
                        borderRadius: BorderRadius.circular(10),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                          decoration: BoxDecoration(
                            color: cardBg,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: border),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.language, size: 15, color: Color(0xFF059669)),
                              const SizedBox(width: 4),
                              Text(
                                widget.language == 'en' ? 'EN' : 'አማ',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w900,
                                  color: textPrimary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      InkWell(
                        onTap: widget.onToggleTheme,
                        borderRadius: BorderRadius.circular(10),
                        child: Container(
                          padding: const EdgeInsets.all(7),
                          decoration: BoxDecoration(
                            color: cardBg,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: border),
                          ),
                          child: Icon(
                            widget.isDark ? Icons.wb_sunny_rounded : Icons.nightlight_round,
                            size: 16,
                            color: widget.isDark ? Colors.amber : textSub,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(20),
                  child: Container(
                    constraints: const BoxConstraints(maxWidth: 380),
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: cardBg,
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(color: border),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: widget.isDark ? 0.35 : 0.06),
                          blurRadius: 24,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 56,
                          height: 56,
                          decoration: BoxDecoration(
                            color: const Color(0xFF059669).withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: const Icon(
                            Icons.soup_kitchen_rounded,
                            color: Color(0xFF059669),
                            size: 30,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFF059669).withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            tr('pinRequired').toUpperCase(),
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w900,
                              color: Color(0xFF059669),
                              letterSpacing: 0.8,
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          tr('kitchenStation'),
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                            color: textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          tr('enterPinPrompt'),
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 11, color: textSub, fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 18),

                        // Keyboard-ready PIN Input Field
                        TextField(
                          controller: _pinCtrl,
                          focusNode: _pinFocus,
                          autofocus: true,
                          obscureText: _obscure,
                          keyboardType: TextInputType.number,
                          textAlign: TextAlign.center,
                          maxLength: 6,
                          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                          onChanged: _onPinChanged,
                          onSubmitted: (_) => _submit(),
                          style: TextStyle(
                            fontSize: 22,
                            letterSpacing: 8,
                            fontWeight: FontWeight.w900,
                            color: textPrimary,
                          ),
                          decoration: InputDecoration(
                            counterText: '',
                            hintText: 'PIN...',
                            hintStyle: TextStyle(
                              fontSize: 14,
                              letterSpacing: 2,
                              color: textSub,
                              fontWeight: FontWeight.w700,
                            ),
                            prefixIcon: const Icon(Icons.lock_outline, size: 18, color: Color(0xFF059669)),
                            suffixIcon: IconButton(
                              onPressed: () => setState(() => _obscure = !_obscure),
                              icon: Icon(
                                _obscure ? Icons.visibility_off : Icons.visibility,
                                size: 18,
                                color: textSub,
                              ),
                            ),
                            filled: true,
                            fillColor: widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFF8FAFC),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: BorderSide(
                                color: _errorMsg != null ? Colors.red.shade400 : border,
                                width: 1.5,
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(
                                color: Color(0xFF059669),
                                width: 2,
                              ),
                            ),
                          ),
                        ),

                        if (_errorMsg != null) ...[
                          const SizedBox(height: 8),
                          Text(
                            _errorMsg!,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: Colors.red.shade500,
                            ),
                          ),
                        ],

                        const SizedBox(height: 16),

                        // Numeric Keypad
                        GridView.count(
                          crossAxisCount: 3,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 8,
                          crossAxisSpacing: 8,
                          childAspectRatio: 1.65,
                          children: [
                            for (final d in ['1', '2', '3', '4', '5', '6', '7', '8', '9'])
                              _buildKey(d, cardBg, border, textPrimary, () => _onDigit(d)),
                            _buildKey(tr('clear'), cardBg, border, Colors.red.shade400, _onClear, isSmall: true),
                            _buildKey('0', cardBg, border, textPrimary, () => _onDigit('0')),
                            _buildIconKey(Icons.backspace_outlined, cardBg, border, textSub, _onBackspace),
                          ],
                        ),

                        const SizedBox(height: 16),

                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: _pinCtrl.text.isEmpty ? null : _submit,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF059669),
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(16),
                              ),
                            ),
                            child: Text(
                              tr('unlockStation'),
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildKey(
    String label,
    Color bg,
    Color border,
    Color textColor,
    VoidCallback onTap, {
    bool isSmall = false,
  }) {
    return Material(
      color: widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: border),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: isSmall ? 12 : 18,
              fontWeight: FontWeight.w900,
              color: textColor,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildIconKey(
    IconData icon,
    Color bg,
    Color border,
    Color iconColor,
    VoidCallback onTap,
  ) {
    return Material(
      color: widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: border),
          ),
          child: Icon(icon, size: 20, color: iconColor),
        ),
      ),
    );
  }
}
