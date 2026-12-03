import { createClient } from '@supabase/supabase-js';
import { getOrderBeuMetrics } from '../utils/beuHelpers';
import {
  enqueueMutation,
  drainOutbox,
  registerOutboxExecutor,
  resumeOutbox
} from '../utils/offlineOutbox';
import { toLocalIsoDate } from '../utils/reconciliationHelpers';

export const DEFAULT_LOCAL_MENU_IMAGES = {
  m1: '/menu-images/m1.jpg',
  m2: '/menu-images/m2.jpg',
  m3: '/menu-images/m3.jpg',
  m4: '/menu-images/m4.jpg',
  m5: '/menu-images/m5.jpg',
  m6: '/menu-images/m6.jpg',
  m7: '/menu-images/m7.jpg',
  m8: '/menu-images/m8.jpg',
  m9: '/menu-images/m9.jpg',
  m10: '/menu-images/m10.jpg',
  m11: '/menu-images/m11.jpg',
  m12: '/menu-images/m12.jpg',
  m13: '/menu-images/m13.jpg',
  m14: '/menu-images/m14.jpg',
  m15: '/menu-images/m3.jpg',
  m16: '/menu-images/m16.jpg',
  j1: '/menu-images/j1.jpg',
  j2: '/menu-images/j2.jpg',
  j3: '/menu-images/m1.jpg',
  j4: '/menu-images/j4.jpg',
  j5: '/menu-images/j5.jpg',
  j6: '/menu-images/j6.jpg',
  j7: '/menu-images/j7.jpg',
  j8: '/menu-images/j8.jpg'
};

/**
 * Resolve menu image URL so default items always load instantly from local optimized assets
 * instead of slow external Unsplash CDNs, while preserving custom owner-uploaded photos.
 */
export function resolveFastMenuImageUrl(id, rawUrl) {
  const localDefault = id ? DEFAULT_LOCAL_MENU_IMAGES[id] : undefined;
  if (!rawUrl || String(rawUrl).startsWith('https://images.unsplash.com/')) {
    return localDefault || rawUrl || undefined;
  }
  return rawUrl;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl !== 'https://your-project.supabase.co' &&
  supabaseUrl !== 'https://your-project-id.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

let lastSupabaseSyncError = '';
export const getLastSupabaseSyncError = () => lastSupabaseSyncError;
const recordSyncError = (context, err) => {
  const msg = err?.message || err?.error_description || (typeof err === 'string' ? err : JSON.stringify(err));
  const host = supabaseUrl ? supabaseUrl.replace(/^https?:\/\//, '').split('/')[0] : 'not-configured';
  lastSupabaseSyncError = `[${host}] ${context}: ${msg}`;
  console.warn(lastSupabaseSyncError);
};

const JWT_STORAGE_KEY = 'maraki_session_jwt';
const OFFLINE_PIN_CACHE_KEY = 'maraki_offline_pin_hashes_v1';

let activeJwt = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(JWT_STORAGE_KEY) || '' : '';

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      },
      global: {
        headers: activeJwt ? { Authorization: `Bearer ${activeJwt}` } : {}
      }
    })
  : null;

async function hashPinSalted(role, pin) {
  const raw = `maraki:${role}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return raw;
}

export const authService = {
  getJwt: () => activeJwt,
  setJwt(token) {
    activeJwt = token || '';
    if (typeof sessionStorage !== 'undefined') {
      if (activeJwt) sessionStorage.setItem(JWT_STORAGE_KEY, activeJwt);
      else sessionStorage.removeItem(JWT_STORAGE_KEY);
    }
    if (supabase) {
      supabase.rest.headers = {
        ...supabase.rest.headers,
        ...(activeJwt ? { Authorization: `Bearer ${activeJwt}` } : {})
      };
    }
    if (activeJwt) resumeOutbox();
  },
  async pinLogin(role, pin) {
    const cleanRole = role === 'shift' ? 'reconciliation' : role;
    const cleanPin = String(pin || '').trim();
    if (!cleanPin) return { ok: false, error: 'PIN_REQUIRED' };

    if (isSupabaseConfigured && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/pin-login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseAnonKey
          },
          body: JSON.stringify({ role: cleanRole, pin: cleanPin })
        });
        if (res.ok) {
          const body = await res.json();
          if (body?.ok && body?.access_token) {
            this.setJwt(body.access_token);
            try {
              const cache = JSON.parse(localStorage.getItem(OFFLINE_PIN_CACHE_KEY) || '{}');
              cache[cleanRole] = await hashPinSalted(cleanRole, cleanPin);
              localStorage.setItem(OFFLINE_PIN_CACHE_KEY, JSON.stringify(cache));
            } catch {}
            return { ok: true, mode: 'online', staff: body.staff };
          }
        } else if (res.status === 401 || res.status === 429) {
          const errBody = await res.json().catch(() => ({}));
          return { ok: false, error: errBody?.error || 'INVALID_CREDENTIALS', retryAfterSec: errBody?.retry_after_sec };
        }
      } catch {
        // Network failure -> fall through to offline salted PIN cache
      }
    }

    try {
      const cache = JSON.parse(localStorage.getItem(OFFLINE_PIN_CACHE_KEY) || '{}');
      const expectedHash = cache[cleanRole];
      if (expectedHash) {
        const candidate = await hashPinSalted(cleanRole, cleanPin);
        if (candidate === expectedHash) {
          return { ok: true, mode: 'offline_cached' };
        }
        return { ok: false, error: 'INVALID_CREDENTIALS' };
      }
    } catch {}

    return { ok: false, error: 'OFFLINE_NO_CACHE' };
  }
};

registerOutboxExecutor(async (rpcName, payload) => {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase.rpc(rpcName, payload);
  if (error) throw error;
  return { data };
});

const appStateTimers = new Map();
let isApplyingRemoteSync = false;

export const setApplyingRemoteSync = (val) => {
  isApplyingRemoteSync = Boolean(val);
};

/**
 * Data Service with LocalStorage Fallback
 * Works 100% offline or when Supabase keys are not yet provided.
 */
export const dbService = {
  // --- APP STATE (JSONB Key-Value Sync for Settings, Plans, Inventory, Settlements, Reminders) ---
  async fetchAllAppState() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('app_state')
          .select('key, value');
        if (error) {
          console.warn('Supabase app_state fetch warning:', error);
          return null;
        }
        const map = {};
        (data || []).forEach(row => {
          map[row.key] = row.value;
        });
        return map;
      } catch (err) {
        console.warn('Supabase offline fallback for fetchAllAppState:', err);
      }
    }
    return null;
  },

  saveAppState(key, value) {
    if (!isSupabaseConfigured || !supabase || !key || isApplyingRemoteSync) return;
    if (appStateTimers.has(key)) {
      clearTimeout(appStateTimers.get(key));
    }
    const timer = setTimeout(async () => {
      appStateTimers.delete(key);
      try {
        const { error } = await supabase
          .from('app_state')
          .upsert(
            [{ key, value, updated_at: new Date().toISOString() }],
            { onConflict: 'key' }
          );
        if (error) console.warn(`Supabase app_state save warning (${key}):`, error);
      } catch (err) {
        console.warn(`Supabase offline fallback for app_state (${key}):`, err);
      }
    }, 350);
    appStateTimers.set(key, timer);
  },

  async fetchAppStateKey(key) {
    if (!isSupabaseConfigured || !supabase || !key) return null;
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (error) return null;
      return data ? data.value : null;
    } catch (err) {
      return null;
    }
  },

  async saveAppStateImmediate(key, value) {
    if (!isSupabaseConfigured || !supabase || !key) return null;
    if (appStateTimers.has(key)) {
      clearTimeout(appStateTimers.get(key));
      appStateTimers.delete(key);
    }
    try {
      const { error } = await supabase
        .from('app_state')
        .upsert(
          [{ key, value, updated_at: new Date().toISOString() }],
          { onConflict: 'key' }
        );
      if (error) console.warn(`Supabase immediate app_state save warning (${key}):`, error);
      return !error;
    } catch (err) {
      return null;
    }
  },

  async deleteAppState(key) {
    if (!isSupabaseConfigured || !supabase || !key) return null;
    try {
      const { error } = await supabase.from('app_state').delete().eq('key', key);
      if (error) console.warn(`Supabase app_state delete warning (${key}):`, error);
    } catch (err) {
      console.warn(`Supabase offline fallback for deleteAppState (${key}):`, err);
    }
    return null;
  },

  async clearAllCloudData({ includeSettings = false } = {}) {
    if (!isSupabaseConfigured || !supabase) return null;
    appStateTimers.forEach(timer => clearTimeout(timer));
    appStateTimers.clear();
    try {
      await Promise.all([
        supabase.from('orders').delete().neq('id', ''),
        supabase.from('adari_ledger').delete().neq('id', ''),
        supabase.from('expenses').delete().neq('id', ''),
        supabase.from('packaging_audits').delete().neq('id', ''),
        supabase.from('inventory_transactions').delete().neq('id', ''),
        supabase.from('stock_receipts').delete().neq('id', '')
      ]);
      const dataKeys = [
        'maraki_shift_settlements',
        'maraki_box_purchases_v1',
        'maraki_box_manual_issues_v1',
        'maraki_box_starting_stock',
        'maraki_waste_boxes',
        'maraki_waste_cups',
        'maraki_shift_manual_transfers',
        'maraki_waiter_pending_debts',
        'maraki_actual_expenses',
        'maraki_day_closes',
        'maraki_plan_recurring',
        'maraki_plan_purchases',
        'maraki_plan_salaries',
        'maraki_plan_tasks',
        'maraki_plan_goals',
        'maraki_plan_notes',
        'maraki_opening_cash_balance',
        'maraki_expected_income',
        'maraki_price_change_log_v1',
        'maraki_schedule_reminders',
        'maraki_ingredient_txns_v1'
      ];
      if (includeSettings) {
        await Promise.all([
          supabase.from('recipe_ingredients').delete().neq('id', ''),
          supabase.from('product_recipes').delete().neq('product_id', ''),
          supabase.from('ingredients').delete().neq('id', '')
        ]);
        dataKeys.push(
          'maraki_standard_juice_price',
          'maraki_shift_default_waiters_v1',
          'maraki_waiters_list_v3',
          'maraki_stock_thresholds_v1',
          'maraki_menu_edit_pin_lock',
          'maraki_ingredients_v1',
          'maraki_recipes_v1',
          'maraki_ingredient_engine_initialized_v1',
          'maraki_inventory_settings_v1'
        );
      }
      await supabase.from('app_state').delete().in('key', dataKeys);
    } catch (err) {
      console.warn('Supabase clearAllCloudData warning:', err);
    }
    return null;
  },

  // --- MENU ITEMS ---
  async fetchMenuItems() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('menu_items')
          .select('*')
          .order('created_at', { ascending: true });
        if (error) {
          recordSyncError('fetchMenuItems', error);
          return null;
        }
        return (data || []).map(row => ({
          id: row.id,
          name: row.name,
          englishName: row.english_name || row.name,
          category: row.category || 'Other',
          itemType: row.menu_type === 'Juice' || row.container_type === 'cup' ? 'juice' : 'food',
          price: Number(row.price) || 0,
          homePrice: row.home_price !== null && row.home_price !== undefined ? Number(row.home_price) : null,
          originalPrice: row.original_price !== null && row.original_price !== undefined ? Number(row.original_price) : null,
          containerType: row.container_type || 'box',
          isAvailable: row.is_available !== false,
          emoji: row.emoji || (row.container_type === 'cup' ? '🥤' : '🥗'),
          imageUrl: resolveFastMenuImageUrl(row.id, row.image_url),
          description: row.description || ''
        }));
      } catch (err) {
        console.warn('Supabase offline fallback for fetchMenuItems:', err);
      }
    }
    return null;
  },

  async syncMenuItems(nextMenu, prevMenu = []) {
    if (isSupabaseConfigured && supabase) {
      try {
        const rows = (nextMenu || []).map(item => ({
          id: item.id,
          name: item.name,
          english_name: item.englishName || item.name,
          category: item.category || 'Other',
          menu_type: item.itemType === 'juice' || item.containerType === 'cup' ? 'Juice' : 'Food',
          price: Number(item.price) || 0,
          home_price: item.homePrice !== null && item.homePrice !== undefined && item.homePrice !== '' ? Number(item.homePrice) : null,
          original_price: item.originalPrice !== null && item.originalPrice !== undefined && item.originalPrice !== '' ? Number(item.originalPrice) : null,
          container_type: item.containerType === 'cup' || item.itemType === 'juice' ? 'cup' : 'box',
          is_available: item.isAvailable !== false,
          emoji: item.emoji || '🥗',
          image_url: item.imageUrl || null,
          description: item.description || ''
        }));

        if (rows.length > 0) {
          const { error: upsertError } = await supabase
            .from('menu_items')
            .upsert(rows, { onConflict: 'id' });
          if (upsertError) console.warn('Supabase menu_items upsert warning:', upsertError);
        }

        const nextIds = new Set((nextMenu || []).map(i => i.id));
        const deletedIds = (prevMenu || []).map(i => i.id).filter(id => !nextIds.has(id));
        if (deletedIds.length > 0) {
          const { error: deleteError } = await supabase
            .from('menu_items')
            .delete()
            .in('id', deletedIds);
          if (deleteError) console.warn('Supabase menu_items delete warning:', deleteError);
        }
        return true;
      } catch (err) {
        console.warn('Supabase offline fallback for syncMenuItems:', err);
      }
    }
    return null;
  },

  // --- ORDERS ---
  async fetchOrders() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) {
          console.warn('Supabase orders fetch warning:', error);
          return null;
        }
        return (data || []).map(row => {
          const items = Array.isArray(row.items) ? row.items : [];
          const baseOrder = {
            id: row.id,
            shift: row.shift,
            staffName: row.staff_name,
            waiterName: row.waiter_name,
            ethiopianDate: row.ethiopian_date,
            channel: row.channel,
            orderType: row.order_type || 'Takeaway',
            beuOrderId: row.beu_order_id,
            paymentMethod: row.payment_method,
            totalAmount: Number(row.total_amount) || 0,
            cupsUsed: Number(row.cups_used) || 0,
            boxesUsed: Number(row.boxes_used) || 0,
            boxesCount: Number(row.boxes_used) || items.reduce((s, i) => s + Number(i.qty || 0), 0),
            isBeuOrder: row.channel === 'BEU Delivery',
            items,
            status: row.status || '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)',
            timestamp: row.created_at
              ? new Date(row.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
              : '',
            createdAt: row.created_at
          };
          const beu = getOrderBeuMetrics(baseOrder);
          return {
            ...baseOrder,
            beuDeductionPct: beu.isBeu && beu.deductionAmount > 0 ? 15 : 0,
            normalSubtotal: beu.normalSubtotal,
            beuDeductionAmount: beu.deductionAmount
          };
        });
      } catch (err) {
        console.warn('Supabase offline fallback for fetchOrders:', err);
      }
    }
    return null;
  },

  async saveOrder(order) {
    if (!isSupabaseConfigured || !supabase) return null;
    const rpcPayload = {
      p_idempotency_key: order.id,
      p_business_date_gregorian: toLocalIsoDate(order.createdAt ? new Date(order.createdAt) : new Date()),
      p_ethiopian_date: order.ethiopianDate || '',
      p_shift_type: String(order.shift || '').toLowerCase().includes('night') ? 'Night' : 'Day',
      p_order_type: order.orderType === 'Home' ? 'Home' : 'Takeaway',
      p_channel: order.channel === 'BEU Delivery' ? 'BEU Delivery' : 'In-Store',
      p_waiter_name: order.waiterName || 'Counter',
      p_payment_method: order.paymentMethod || 'Cash',
      p_beu_order_id: order.beuOrderId || null,
      p_adari_customer_name: order.waiterName || order.customerName || null,
      p_adari_phone: order.phone || null,
      p_items: (order.items || []).map(i => ({ id: i.id, qty: Number(i.qty) || 1, name: i.name, price: i.price }))
    };

    try {
      const rpcRes = await enqueueMutation('rpc_place_order', rpcPayload, {
        orderId: order.id,
        label: `${order.waiterName || 'Order'} (${order.totalAmount || 0} ETB)`
      });
      if (rpcRes?.ok) return rpcRes;
    } catch (err) {
      // Fallback to direct legacy upsert if rpc_place_order is not deployed or rejects missing menu item
      if (!/PGRST202|Could not find the function|MENU_ITEM_NOT_FOUND|401|JWT/i.test(String(err?.message || ''))) {
        console.warn('Order outbox/RPC queued:', err);
        return null;
      }
      const { data, error } = await supabase
        .from('orders')
        .upsert([{
          id: order.id,
          shift: order.shift,
          staff_name: order.staffName,
          waiter_name: order.waiterName || null,
          ethiopian_date: order.ethiopianDate || null,
          channel: order.channel === 'BEU Delivery' ? 'BEU Delivery' : 'In-Store',
          order_type: order.orderType || 'Takeaway',
          beu_order_id: order.beuOrderId || null,
          payment_method: order.paymentMethod,
          total_amount: order.totalAmount,
          cups_used: order.cupsUsed || 0,
          boxes_used: order.boxesUsed || 0,
          items: order.items,
          status: order.status || null,
          created_at: order.createdAt || new Date().toISOString()
        }], { onConflict: 'id' })
        .select();
      if (error) console.warn('Supabase order insert warning:', error);
      return data;
    }
    return null;
  },

  async voidOrderRpc(orderId, reason = 'Voided by Owner') {
    if (!isSupabaseConfigured || !supabase || !orderId) return null;
    return enqueueMutation('rpc_void_order', {
      p_order_id: orderId,
      p_reason: reason
    }, { orderId, label: `Void ${orderId}` });
  },

  async settleAdariRpc(accountId, amountMinor, paymentMethod = 'Cash') {
    if (!isSupabaseConfigured || !supabase || !accountId) return null;
    return enqueueMutation('rpc_settle_adari', {
      p_account_id: accountId,
      p_amount_minor: Math.round(Number(amountMinor) || 0),
      p_payment_method: paymentMethod
    }, { accountId, label: `Settle Adari` });
  },

  async closeShiftRpc(shiftId, countedChannels = {}, physicalPackaging = {}, notes = '') {
    if (!isSupabaseConfigured || !supabase || !shiftId) return null;
    return enqueueMutation('rpc_close_shift', {
      p_shift_id: shiftId,
      p_counted_channels: countedChannels,
      p_physical_packaging: physicalPackaging,
      p_notes: notes
    }, { shiftId, label: `Close shift ${shiftId}` });
  },

  drainSyncOutbox() {
    return drainOutbox();
  },

  async updateOrder(id, patch) {
    if (isSupabaseConfigured && supabase && id) {
      try {
        const dbPatch = {};
        if (patch.status !== undefined) dbPatch.status = patch.status;
        if (patch.ethiopianDate !== undefined) dbPatch.ethiopian_date = patch.ethiopianDate;
        if (patch.shift !== undefined) dbPatch.shift = patch.shift === 'Night Shift' ? 'Night Shift' : 'Day Shift';
        if (patch.channel !== undefined) dbPatch.channel = patch.channel === 'BEU Delivery' ? 'BEU Delivery' : 'In-Store';
        if (patch.orderType !== undefined) dbPatch.order_type = patch.orderType === 'Home' ? 'Home' : 'Takeaway';
        if (patch.beuOrderId !== undefined) dbPatch.beu_order_id = patch.beuOrderId || null;
        if (patch.waiterName !== undefined) dbPatch.waiter_name = patch.waiterName || null;
        if (patch.paymentMethod !== undefined) dbPatch.payment_method = patch.paymentMethod;
        if (patch.totalAmount !== undefined) dbPatch.total_amount = Number(patch.totalAmount) || 0;
        if (patch.boxesUsed !== undefined) dbPatch.boxes_used = Number(patch.boxesUsed) || 0;
        if (patch.cupsUsed !== undefined) dbPatch.cups_used = Number(patch.cupsUsed) || 0;
        if (patch.items !== undefined) dbPatch.items = patch.items;
        const { error } = await supabase.from('orders').update(dbPatch).eq('id', id);
        if (error) console.warn('Supabase order update warning:', error);
      } catch (err) {
        console.warn('Supabase offline fallback for updateOrder:', err);
      }
    }
    return null;
  },

  async deleteOrder(id) {
    if (isSupabaseConfigured && supabase && id) {
      try {
        const { error } = await supabase.from('orders').delete().eq('id', id);
        if (error) console.warn('Supabase order delete warning:', error);
      } catch (err) {
        console.warn('Supabase offline fallback for deleteOrder:', err);
      }
    }
    return null;
  },

  async deleteOrdersByDate(ethiopianDate) {
    if (isSupabaseConfigured && supabase && ethiopianDate) {
      try {
        const { error } = await supabase.from('orders').delete().eq('ethiopian_date', ethiopianDate);
        if (error) console.warn('Supabase deleteOrdersByDate warning:', error);
      } catch (err) {
        console.warn('Supabase offline fallback for deleteOrdersByDate:', err);
      }
    }
    return null;
  },

  async clearAllOrders() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('orders').delete().neq('id', '');
        if (error) console.warn('Supabase clearAllOrders warning:', error);
      } catch (err) {
        console.warn('Supabase offline fallback for clearAllOrders:', err);
      }
    }
    return null;
  },

  // --- ADARI / WAITER PENDING DEBTS ---
  async fetchAdari() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adari_ledger')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) {
          console.warn('Supabase adari fetch warning:', error);
          return null;
        }
        return data || [];
      } catch (err) {
        console.warn('Supabase offline fallback for fetchAdari:', err);
      }
    }
    return null;
  },

  async saveAdari(record) {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adari_ledger')
          .upsert([{
            id: record.id,
            customer_name: record.customerName || record.waiterName || 'Waiter',
            phone: record.customerPhone || record.ethiopianDate || null,
            amount: Number(record.amount || record.expectedCash) || 0,
            status: record.status === 'paid' || record.status === 'settled' ? 'paid' : 'unpaid',
            order_id: record.orderId || null,
            items: record.items || record,
            created_at: record.createdAt || new Date().toISOString()
          }], { onConflict: 'id' })
          .select();
        if (error) console.warn('Supabase adari insert warning:', error);
        return data;
      } catch (err) {
        console.warn('Supabase offline fallback for adari:', err);
      }
    }
    return null;
  },

  async settleAdari(id, settleDetails) {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('adari_ledger')
          .update({
            status: 'paid',
            settled_at: new Date().toISOString(),
            settled_method: settleDetails.method,
            settled_by: settleDetails.staff
          })
          .eq('id', id);
        if (error) console.warn('Supabase settle adari error:', error);
        return data;
      } catch (err) {
        console.warn('Supabase offline fallback for settle adari:', err);
      }
    }
    return null;
  },

  async syncAdariList(nextList = [], prevList = []) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const rows = nextList.map(record => ({
        id: record.id,
        customer_name: record.waiterName || record.customerName || 'Waiter',
        phone: record.ethiopianDate || record.customerPhone || null,
        amount: Number(record.expectedCash ?? record.amount) || 0,
        status: record.status === 'paid' || record.status === 'settled' ? 'paid' : 'unpaid',
        order_id: record.orderId || null,
        items: record,
        settled_at: record.settledAt || null,
        settled_method: ['Cash', 'Telebirr', 'CBE Birr'].includes(record.settledMethod) ? record.settledMethod : null,
        settled_by: record.settledBy || null,
        created_at: record.createdAt || new Date().toISOString()
      }));
      if (rows.length > 0) {
        const { error } = await supabase.from('adari_ledger').upsert(rows, { onConflict: 'id' });
        if (error) console.warn('Supabase syncAdariList upsert warning:', error);
      }
      const nextIds = new Set(nextList.map(r => r.id));
      const deletedIds = prevList.map(r => r.id).filter(id => !nextIds.has(id));
      if (deletedIds.length > 0) {
        const { error } = await supabase.from('adari_ledger').delete().in('id', deletedIds);
        if (error) console.warn('Supabase syncAdariList delete warning:', error);
      }
    } catch (err) {
      console.warn('Supabase offline fallback for syncAdariList:', err);
    }
    return null;
  },

  // --- EXPENSES ---
  async fetchExpenses() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('expenses')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) {
          console.warn('Supabase expenses fetch warning:', error);
          return null;
        }
        return (data || []).map(row => ({
          id: row.id,
          shift: row.shift,
          staffName: row.staff_name,
          type: row.expense_type,
          title: row.title,
          amount: Number(row.amount) || 0,
          category: row.category || 'General',
          createdAt: row.created_at
        }));
      } catch (err) {
        console.warn('Supabase offline fallback for fetchExpenses:', err);
      }
    }
    return null;
  },

  async saveExpense(expense) {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('expenses')
          .upsert([{
            id: expense.id,
            shift: expense.shift || null,
            staff_name: expense.staffName || null,
            expense_type: expense.type === 'bulk_raw_material' ? 'bulk_raw_material' : 'urgent_shop',
            title: expense.title,
            amount: Number(expense.amount) || 0,
            category: expense.category || 'General',
            created_at: expense.createdAt || new Date().toISOString()
          }], { onConflict: 'id' })
          .select();
        if (error) console.warn('Supabase expense insert warning:', error);
        return data;
      } catch (err) {
        console.warn('Supabase offline fallback for expense:', err);
      }
    }
    return null;
  },

  async syncExpenses(nextExpenses = [], prevExpenses = []) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const rows = nextExpenses.map(exp => ({
        id: exp.id,
        shift: exp.shift || null,
        staff_name: exp.staffName || null,
        expense_type: exp.type === 'bulk_raw_material' ? 'bulk_raw_material' : 'urgent_shop',
        title: exp.title || exp.description || 'Expense',
        amount: Number(exp.amount) || 0,
        category: exp.category || 'General',
        created_at: exp.createdAt || new Date().toISOString()
      }));
      if (rows.length > 0) {
        const { error } = await supabase.from('expenses').upsert(rows, { onConflict: 'id' });
        if (error) console.warn('Supabase syncExpenses upsert warning:', error);
      }
      const nextIds = new Set(nextExpenses.map(e => e.id));
      const deletedIds = prevExpenses.map(e => e.id).filter(id => !nextIds.has(id));
      if (deletedIds.length > 0) {
        const { error } = await supabase.from('expenses').delete().in('id', deletedIds);
        if (error) console.warn('Supabase syncExpenses delete warning:', error);
      }
    } catch (err) {
      console.warn('Supabase offline fallback for syncExpenses:', err);
    }
    return null;
  },

  // --- PACKAGING AUDITS (SHIFT RECONCILIATION) ---
  async fetchPackagingAudits() {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('packaging_audits')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) {
          console.warn('Supabase packaging_audits fetch warning:', error);
          return null;
        }
        return data || [];
      } catch (err) {
        console.warn('Supabase offline fallback for fetchPackagingAudits:', err);
      }
    }
    return null;
  },

  async upsertPackagingAudit(settlement) {
    if (!isSupabaseConfigured || !supabase || !settlement) return null;
    try {
      const row = {
        id: settlement.id,
        shift: settlement.shift || 'Day',
        opening_cups: Number(settlement.openingCups) || 0,
        opening_boxes: Number(settlement.openingBoxes) || 0,
        cups_sold: Number(settlement.cupsSold) || 0,
        boxes_sold: Number(settlement.boxesSold) || 0,
        waste_cups: Number(settlement.wasteCups) || 0,
        waste_boxes: Number(settlement.wasteBoxes) || 0,
        closing_cups_physical: settlement.cupsLeft !== undefined ? Number(settlement.cupsLeft) : null,
        closing_boxes_physical: settlement.boxesLeft !== undefined ? Number(settlement.boxesLeft) : null,
        audited_by: settlement.waiterName || settlement.staffName || 'Cashier',
        created_at: settlement.timestamp || new Date().toISOString()
      };
      const { error } = await supabase
        .from('packaging_audits')
        .upsert([row], { onConflict: 'id' });
      if (error) console.warn('Supabase packaging_audits upsert warning:', error);
    } catch (err) {
      console.warn('Supabase offline fallback for upsertPackagingAudit:', err);
    }
    return null;
  },

  // --- INGREDIENT INVENTORY, RECIPES, RECEIPTS & ATOMIC TRANSACTIONS ---
  async fetchInventoryBundle() {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const [
        { data: ingRows, error: ingErr },
        { data: riRows, error: riErr },
        { data: prRows, error: prErr },
        { data: recRows, error: recErr },
        { data: txRows, error: txErr },
        { data: settingsRow, error: setErr }
      ] = await Promise.all([
        supabase.from('ingredients').select('*').order('created_at', { ascending: true }),
        supabase.from('recipe_ingredients').select('*').order('created_at', { ascending: true }),
        supabase.from('product_recipes').select('*'),
        supabase.from('stock_receipts').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('inventory_transactions').select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from('inventory_settings').select('*').eq('id', 'default').maybeSingle()
      ]);

      if (ingErr) {
        recordSyncError('fetchInventoryBundle(ingredients)', ingErr);
        return null;
      }
      lastSupabaseSyncError = '';
      if (riErr || prErr || recErr || txErr || setErr) {
        console.warn('Supabase inventory bundle warning:', riErr || prErr || recErr || txErr || setErr);
      }

      const ingredients = (ingRows || []).map(r => ({
        id: r.id,
        sku: r.sku || '',
        name: r.name,
        englishName: r.english_name || r.name,
        emoji: r.emoji || '📦',
        category: r.category || 'Other supplies',
        purchaseUnit: r.purchase_unit || 'kg',
        recipeUnit: r.recipe_unit || 'g',
        recipeUnitsPerPurchaseUnit: Number(r.recipe_units_per_purchase_unit) || 1,
        yieldCupsPerUnit: r.yield_cups_per_unit !== null && r.yield_cups_per_unit !== undefined ? Number(r.yield_cups_per_unit) : null,
        initialStock: Number(r.initial_stock) || 0,
        currentStock: Number(r.current_stock) || 0,
        minStockLevel: Number(r.min_stock_level) || 0,
        reorderLevel: Number(r.reorder_level) || 0,
        maxStockLevel: r.max_stock_level !== null && r.max_stock_level !== undefined ? Number(r.max_stock_level) : null,
        targetStockLevel: Number(r.target_stock_level) || 0,
        averageCost: Number(r.average_cost) || 0,
        supplier: r.supplier || '',
        storageLocation: r.storage_location || '',
        expirationDate: r.expiration_date || '',
        status: r.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        description: r.description || '',
        conversionNote: r.conversion_note || '',
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }));

      // Build recipes preferring normalized recipe_ingredients, supplemented by product_recipes metadata
      const riByProduct = new Map();
      (riRows || []).forEach(line => {
        if (!riByProduct.has(line.product_id)) riByProduct.set(line.product_id, []);
        riByProduct.get(line.product_id).push({
          id: line.id,
          ingredientId: line.ingredient_id,
          qtyPerUnit: Number(line.qty_per_serving) || 0,
          unit: line.unit,
          wastagePct: Number(line.wastage_pct) || 0,
          isMandatory: line.is_mandatory !== false,
          notes: line.notes || ''
        });
      });

      const prById = new Map((prRows || []).map(pr => [pr.product_id, pr]));
      const allRecipeProductIds = new Set([...riByProduct.keys(), ...prById.keys()]);
      const recipes = Array.from(allRecipeProductIds).map(productId => {
        const pr = prById.get(productId);
        const normLines = riByProduct.get(productId);
        const fallbackLines = Array.isArray(pr?.ingredients) ? pr.ingredients : [];
        return {
          productId,
          productName: pr?.product_name || productId,
          yieldUnit: pr?.yield_unit || 'order',
          notes: pr?.notes || '',
          isActive: pr?.is_active !== false,
          ingredients: normLines && normLines.length > 0 ? normLines : fallbackLines,
          updatedAt: pr?.updated_at
        };
      });

      const receipts = (recRows || []).map(r => ({
        id: r.id,
        ingredientId: r.ingredient_id,
        ingredientName: r.ingredient_name,
        quantity: Number(r.quantity) || 0,
        unit: r.unit,
        purchasePrice: Number(r.purchase_price) || 0,
        totalCost: Number(r.total_cost) || 0,
        supplier: r.supplier || '',
        purchaseDate: r.purchase_date,
        expirationDate: r.expiration_date || '',
        invoiceRef: r.invoice_ref || '',
        notes: r.notes || '',
        receivedBy: r.received_by || 'Admin',
        createdAt: r.created_at
      }));

      const transactions = (txRows || []).map(t => ({
        id: t.id,
        type: t.type,
        ingredientId: t.ingredient_id,
        ingredientName: t.ingredient_name || t.ingredient_id,
        qty: Number(t.qty) || 0,
        signedQty: Number(t.signed_qty) || 0,
        unit: t.unit,
        cost: Number(t.cost) || 0,
        unitCost: Number(t.unit_cost) || 0,
        stockBefore: t.stock_before !== null && t.stock_before !== undefined ? Number(t.stock_before) : null,
        stockAfter: t.stock_after !== null && t.stock_after !== undefined ? Number(t.stock_after) : null,
        supplier: t.supplier || '',
        staffName: t.staff_name || 'Staff',
        orderId: t.order_id || null,
        purchaseId: t.purchase_id || null,
        referenceCode: t.reference_code || '',
        orderStatusAtTx: t.order_status_at_tx || '',
        reason: t.reason || t.type,
        note: t.note || '',
        date: t.tx_date || (t.created_at ? t.created_at.slice(0, 10) : ''),
        createdAt: t.created_at
      }));

      const settings = settingsRow
        ? {
            id: settingsRow.id,
            allowNegativeStock: Boolean(settingsRow.allow_negative_stock),
            insufficientStockPolicy: settingsRow.insufficient_stock_policy || 'warn_and_allow',
            autoSyncMenuAvailability: Boolean(settingsRow.auto_sync_menu_availability),
            expiringSoonDays: Number(settingsRow.expiring_soon_days ?? 5),
            updatedBy: settingsRow.updated_by || 'Admin',
            updatedAt: settingsRow.updated_at
          }
        : null;

      return { ingredients, recipes, receipts, transactions, settings };
    } catch (err) {
      recordSyncError('fetchInventoryBundle(network)', err);
      return null;
    }
  },

  async saveIngredientRemote(ing) {
    if (!isSupabaseConfigured || !supabase || !ing?.id) return null;
    try {
      const row = {
        id: ing.id,
        sku: ing.sku ? String(ing.sku).trim() : null,
        name: ing.name || ing.englishName,
        english_name: ing.englishName || ing.name,
        emoji: ing.emoji || '📦',
        category: ing.category || 'Other supplies',
        purchase_unit: ing.purchaseUnit || 'kg',
        recipe_unit: ing.recipeUnit || 'g',
        recipe_units_per_purchase_unit: Math.max(0.0001, Number(ing.recipeUnitsPerPurchaseUnit) || 1),
        yield_cups_per_unit: ing.yieldCupsPerUnit ? Number(ing.yieldCupsPerUnit) : null,
        initial_stock: Number(ing.initialStock) || 0,
        current_stock: ing.currentStock !== undefined ? Number(ing.currentStock) : Number(ing.initialStock) || 0,
        min_stock_level: Number(ing.minStockLevel) || 0,
        reorder_level: Number(ing.reorderLevel) || 0,
        max_stock_level: ing.maxStockLevel !== null && ing.maxStockLevel !== undefined && ing.maxStockLevel !== '' ? Number(ing.maxStockLevel) : null,
        target_stock_level: Number(ing.targetStockLevel) || 0,
        average_cost: Number(ing.averageCost) || 0,
        supplier: ing.supplier || null,
        storage_location: ing.storageLocation || null,
        expiration_date: ing.expirationDate || null,
        status: ing.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        description: ing.description || null,
        conversion_note: ing.conversionNote || null,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await supabase.from('ingredients').upsert([row], { onConflict: 'id' }).select();
      if (error) {
        console.warn('Supabase saveIngredientRemote warning:', error);
        return { error };
      }
      return { data };
    } catch (err) {
      console.warn('Supabase offline fallback for saveIngredientRemote:', err);
      return null;
    }
  },

  async syncIngredientsRemote(list = []) {
    if (!isSupabaseConfigured || !supabase || !Array.isArray(list) || list.length === 0) return null;
    try {
      const rows = list.map(ing => ({
        id: ing.id,
        sku: ing.sku ? String(ing.sku).trim() : null,
        name: ing.name || ing.englishName,
        english_name: ing.englishName || ing.name,
        emoji: ing.emoji || '📦',
        category: ing.category || 'Other supplies',
        purchase_unit: ing.purchaseUnit || 'kg',
        recipe_unit: ing.recipeUnit || 'g',
        recipe_units_per_purchase_unit: Math.max(0.0001, Number(ing.recipeUnitsPerPurchaseUnit) || 1),
        yield_cups_per_unit: ing.yieldCupsPerUnit ? Number(ing.yieldCupsPerUnit) : null,
        initial_stock: Number(ing.initialStock) || 0,
        current_stock: ing.currentStock !== undefined ? Number(ing.currentStock) : Number(ing.initialStock) || 0,
        min_stock_level: Number(ing.minStockLevel) || 0,
        reorder_level: Number(ing.reorderLevel) || 0,
        max_stock_level: ing.maxStockLevel !== null && ing.maxStockLevel !== undefined && ing.maxStockLevel !== '' ? Number(ing.maxStockLevel) : null,
        target_stock_level: Number(ing.targetStockLevel) || 0,
        average_cost: Number(ing.averageCost) || 0,
        supplier: ing.supplier || null,
        storage_location: ing.storageLocation || null,
        expiration_date: ing.expirationDate || null,
        status: ing.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        description: ing.description || null,
        conversion_note: ing.conversionNote || null,
        updated_at: new Date().toISOString()
      }));
      const { error } = await supabase.from('ingredients').upsert(rows, { onConflict: 'id' });
      if (error) console.warn('Supabase syncIngredientsRemote warning:', error);
      return !error;
    } catch (err) {
      console.warn('Supabase offline fallback for syncIngredientsRemote:', err);
      return null;
    }
  },

  async deleteIngredientRemote(id) {
    if (!isSupabaseConfigured || !supabase || !id) return null;
    try {
      const { error } = await supabase.from('ingredients').delete().eq('id', id);
      if (error) console.warn('Supabase deleteIngredientRemote warning:', error);
      return !error;
    } catch (err) {
      console.warn('Supabase offline fallback for deleteIngredientRemote:', err);
      return null;
    }
  },

  async saveProductRecipeRemote(recipe) {
    if (!isSupabaseConfigured || !supabase || !recipe?.productId) return null;
    try {
      const now = new Date().toISOString();
      const lines = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
      const { error: prErr } = await supabase.from('product_recipes').upsert([{
        product_id: recipe.productId,
        product_name: recipe.productName || recipe.productId,
        yield_unit: recipe.yieldUnit || 'order',
        notes: recipe.notes || null,
        is_active: recipe.isActive !== false,
        updated_by: recipe.updatedBy || 'Admin',
        ingredients: lines,
        updated_at: now
      }], { onConflict: 'product_id' });
      if (prErr) console.warn('Supabase product_recipes upsert warning:', prErr);

      const { error: delErr } = await supabase
        .from('recipe_ingredients')
        .delete()
        .eq('product_id', recipe.productId);
      if (delErr) console.warn('Supabase recipe_ingredients clear warning:', delErr);

      if (lines.length > 0) {
        const riRows = lines.map(l => ({
          id: l.id || `ri-${recipe.productId}-${l.ingredientId}`,
          product_id: recipe.productId,
          ingredient_id: l.ingredientId,
          qty_per_serving: Math.max(0, Number(l.qtyPerUnit) || 0),
          unit: l.unit || 'g',
          wastage_pct: Math.max(0, Math.min(100, Number(l.wastagePct) || 0)),
          is_mandatory: l.isMandatory !== false,
          notes: l.notes || null,
          updated_at: now
        }));
        const { error: insErr } = await supabase
          .from('recipe_ingredients')
          .upsert(riRows, { onConflict: 'product_id,ingredient_id' });
        if (insErr) console.warn('Supabase recipe_ingredients upsert warning:', insErr);
      }
      return true;
    } catch (err) {
      console.warn('Supabase offline fallback for saveProductRecipeRemote:', err);
      return null;
    }
  },

  async syncRecipesRemote(recipes = []) {
    if (!isSupabaseConfigured || !supabase || !Array.isArray(recipes)) return null;
    try {
      for (const r of recipes) {
        await this.saveProductRecipeRemote(r);
      }
      return true;
    } catch (err) {
      console.warn('Supabase offline fallback for syncRecipesRemote:', err);
      return null;
    }
  },

  async recordStockReceiptRpc({
    receiptId,
    txId,
    ingredientId,
    quantity,
    unit,
    purchasePrice = 0,
    totalCost = 0,
    supplier = '',
    purchaseDate,
    expirationDate = null,
    invoiceRef = '',
    notes = '',
    receivedBy = 'Admin'
  }) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.rpc('record_stock_receipt', {
        p_receipt_id: receiptId,
        p_tx_id: txId,
        p_ingredient_id: ingredientId,
        p_quantity: Number(quantity) || 0,
        p_unit: unit || null,
        p_purchase_price: Number(purchasePrice) || 0,
        p_total_cost: Number(totalCost) || 0,
        p_supplier: supplier || null,
        p_purchase_date: purchaseDate || null,
        p_expiration_date: expirationDate || null,
        p_invoice_ref: invoiceRef || null,
        p_notes: notes || null,
        p_received_by: receivedBy || 'Admin'
      });
      if (error) {
        console.warn('Supabase record_stock_receipt RPC warning:', error);
        return { ok: false, error: error.message };
      }
      return data;
    } catch (err) {
      console.warn('Supabase offline fallback for recordStockReceiptRpc:', err);
      return null;
    }
  },

  async recordStockAdjustmentRpc({
    txId,
    ingredientId,
    type,
    qty,
    sign,
    reason,
    note = '',
    staffName = 'Admin',
    txDate,
    allowNegative = true
  }) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.rpc('record_stock_adjustment', {
        p_tx_id: txId,
        p_ingredient_id: ingredientId,
        p_type: type,
        p_qty: Number(qty) || 0,
        p_sign: sign >= 0 ? 1 : -1,
        p_reason: reason || type,
        p_note: note || null,
        p_staff_name: staffName || 'Admin',
        p_tx_date: txDate || null,
        p_allow_negative: allowNegative
      });
      if (error) {
        console.warn('Supabase record_stock_adjustment RPC warning:', error);
        return { ok: false, error: error.message };
      }
      return data;
    } catch (err) {
      console.warn('Supabase offline fallback for recordStockAdjustmentRpc:', err);
      return null;
    }
  },

  async applyOrderDeductionRpc({
    orderId,
    items,
    staffName = 'Chef POS',
    allowNegative = null,
    txDate = null,
    orderStatus = 'CONFIRMED'
  }) {
    if (!isSupabaseConfigured || !supabase || !orderId) return null;
    try {
      const { data, error } = await supabase.rpc('apply_order_inventory_deduction', {
        p_order_id: orderId,
        p_items: (items || []).map(i => ({ id: i.id, qty: Number(i.qty) || 0 })),
        p_staff: staffName || 'Chef POS',
        p_allow_negative: allowNegative,
        p_tx_date: txDate || null,
        p_order_status: orderStatus || 'CONFIRMED'
      });
      if (error) {
        console.warn('Supabase apply_order_inventory_deduction RPC warning:', error);
        return { ok: false, error: error.message };
      }
      return data;
    } catch (err) {
      console.warn('Supabase offline fallback for applyOrderDeductionRpc:', err);
      return null;
    }
  },

  async reverseOrderDeductionRpc({
    orderId,
    staffName = 'Admin',
    restoreStock = true,
    reason = 'Order Cancelled / Reversed',
    txDate = null
  }) {
    if (!isSupabaseConfigured || !supabase || !orderId) return null;
    try {
      const { data, error } = await supabase.rpc('reverse_order_inventory_deduction', {
        p_order_id: orderId,
        p_staff: staffName || 'Admin',
        p_restore_stock: Boolean(restoreStock),
        p_reason: reason || 'Order Cancelled / Reversed',
        p_tx_date: txDate || null
      });
      if (error) {
        console.warn('Supabase reverse_order_inventory_deduction RPC warning:', error);
        return { ok: false, error: error.message };
      }
      return data;
    } catch (err) {
      console.warn('Supabase offline fallback for reverseOrderDeductionRpc:', err);
      return null;
    }
  },

  async saveInventorySettingsRemote(settings) {
    if (!isSupabaseConfigured || !supabase || !settings) return null;
    try {
      const { error } = await supabase.from('inventory_settings').upsert([{
        id: 'default',
        allow_negative_stock: Boolean(settings.allowNegativeStock),
        insufficient_stock_policy: settings.insufficientStockPolicy || 'warn_and_allow',
        auto_sync_menu_availability: Boolean(settings.autoSyncMenuAvailability),
        expiring_soon_days: Math.max(0, Number(settings.expiringSoonDays ?? 5)),
        updated_by: settings.updatedBy || 'Admin',
        updated_at: new Date().toISOString()
      }], { onConflict: 'id' });
      if (error) console.warn('Supabase saveInventorySettingsRemote warning:', error);
      return !error;
    } catch (err) {
      console.warn('Supabase offline fallback for saveInventorySettingsRemote:', err);
      return null;
    }
  }
};
