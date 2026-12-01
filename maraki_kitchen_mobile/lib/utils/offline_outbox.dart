import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

enum SyncErrorKind { retryable, authExpired, terminalConflict }

class OfflineOutbox {
  static Database? _db;
  static bool authPaused = false;
  static bool _draining = false;
  static Timer? _retryTimer;

  static final ValueNotifier<int> pendingCount = ValueNotifier<int>(0);
  static final ValueNotifier<bool> isAuthPaused = ValueNotifier<bool>(false);
  static final ValueNotifier<List<Map<String, dynamic>>> exceptions =
      ValueNotifier<List<Map<String, dynamic>>>(const []);

  static Future<Database> _getDb() async {
    if (_db != null) return _db!;
    final dbPath = await getDatabasesPath();
    _db = await openDatabase(
      p.join(dbPath, 'maraki_kitchen_sync.db'),
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE sync_outbox (
            idempotency_key TEXT PRIMARY KEY,
            rpc_name TEXT NOT NULL,
            payload TEXT NOT NULL,
            meta TEXT,
            attempts INTEGER NOT NULL DEFAULT 0,
            last_error TEXT,
            created_at INTEGER NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE sync_exceptions (
            idempotency_key TEXT PRIMARY KEY,
            rpc_name TEXT NOT NULL,
            payload TEXT NOT NULL,
            meta TEXT,
            error TEXT NOT NULL,
            failed_at INTEGER NOT NULL
          )
        ''');
      },
    );
    await _refreshNotifiers();
    return _db!;
  }

  static Future<void> _refreshNotifiers() async {
    final db = _db;
    if (db == null) return;
    final outboxRows = await db.query('sync_outbox', orderBy: 'created_at ASC');
    final excRows = await db.query('sync_exceptions', orderBy: 'failed_at DESC');
    pendingCount.value = outboxRows.length;
    isAuthPaused.value = authPaused;
    exceptions.value = excRows;
  }

  static SyncErrorKind classifyError(Object err) {
    final msg = err.toString();
    if (RegExp(r'401|jwt|unauthorized|invalid_token|expired', caseSensitive: false).hasMatch(msg)) {
      return SyncErrorKind.authExpired;
    }
    if (RegExp(
      r'SHIFT_CLOSED|INSUFFICIENT_STOCK|MENU_ITEM_NOT_FOUND|INVALID_SETTLEMENT_AMOUNT|P0001|400|403|404|409|422',
      caseSensitive: false,
    ).hasMatch(msg)) {
      return SyncErrorKind.terminalConflict;
    }
    return SyncErrorKind.retryable;
  }

  static Future<void> enqueue(
    String rpcName,
    Map<String, dynamic> payload, {
    Map<String, dynamic>? meta,
    required Future<void> Function(String rpcName, Map<String, dynamic> payload) executor,
  }) async {
    final db = await _getDb();
    final key = (payload['p_idempotency_key'] ?? 'mob-${DateTime.now().microsecondsSinceEpoch}').toString();
    final normalizedPayload = {...payload, 'p_idempotency_key': key};

    await db.insert(
      'sync_outbox',
      {
        'idempotency_key': key,
        'rpc_name': rpcName,
        'payload': jsonEncode(normalizedPayload),
        'meta': meta != null ? jsonEncode(meta) : null,
        'attempts': 0,
        'created_at': DateTime.now().millisecondsSinceEpoch,
      },
      conflictAlgorithm: ConflictAlgorithm.ignore,
    );
    await _refreshNotifiers();
    await drain(executor);
  }

  static Future<void> drain(
    Future<void> Function(String rpcName, Map<String, dynamic> payload) executor,
  ) async {
    if (_draining || authPaused) return;
    _draining = true;
    try {
      final db = await _getDb();
      final rows = await db.query('sync_outbox', orderBy: 'created_at ASC');
      for (final row in rows) {
        if (authPaused) break;
        final key = row['idempotency_key'] as String;
        final rpcName = row['rpc_name'] as String;
        final payload = Map<String, dynamic>.from(jsonDecode(row['payload'] as String) as Map);

        try {
          await executor(rpcName, payload);
          await db.delete('sync_outbox', where: 'idempotency_key = ?', whereArgs: [key]);
        } catch (err) {
          final kind = classifyError(err);
          if (kind == SyncErrorKind.authExpired) {
            authPaused = true;
            break;
          }
          if (kind == SyncErrorKind.terminalConflict) {
            await db.delete('sync_outbox', where: 'idempotency_key = ?', whereArgs: [key]);
            await db.insert(
              'sync_exceptions',
              {
                'idempotency_key': key,
                'rpc_name': rpcName,
                'payload': row['payload'],
                'meta': row['meta'],
                'error': err.toString(),
                'failed_at': DateTime.now().millisecondsSinceEpoch,
              },
              conflictAlgorithm: ConflictAlgorithm.replace,
            );
            continue;
          }
          final nextAttempts = ((row['attempts'] as int?) ?? 0) + 1;
          await db.update(
            'sync_outbox',
            {'attempts': nextAttempts, 'last_error': err.toString()},
            where: 'idempotency_key = ?',
            whereArgs: [key],
          );
          final delaySec = (1 << (nextAttempts > 5 ? 5 : nextAttempts)).clamp(2, 30);
          _retryTimer?.cancel();
          _retryTimer = Timer(Duration(seconds: delaySec), () => drain(executor));
          break;
        }
      }
    } finally {
      _draining = false;
      await _refreshNotifiers();
    }
  }

  static Future<void> resume(
    Future<void> Function(String rpcName, Map<String, dynamic> payload) executor,
  ) async {
    authPaused = false;
    await _refreshNotifiers();
    await drain(executor);
  }

  static Future<void> dismissException(String idempotencyKey) async {
    final db = await _getDb();
    await db.delete('sync_exceptions', where: 'idempotency_key = ?', whereArgs: [idempotencyKey]);
    await _refreshNotifiers();
  }
}
