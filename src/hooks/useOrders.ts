import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AdminOrder, OrderStatus, CartItem } from '../types';

const LOCAL_STORAGE_KEY = 'afoodable_orders_v1';
const CLEANUP_TS_KEY = 'afoodable_orders_cleanup_ts_v1';
const FINISHED_ORDER_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 2 weeks
const CLEANUP_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check at most once per hour

const isExpiredFinishedOrder = (order: AdminOrder, cutoffMs: number): boolean => {
  if (order.status !== 'completed' && order.status !== 'cancelled') return false;
  const refTime = new Date(order.updatedAt || order.createdAt).getTime();
  return Number.isFinite(refTime) && refTime < cutoffMs;
};

export interface CreateOrderInput {
  customerName: string;
  contactNumber: string;
  serviceType: 'dine-in' | 'pickup' | 'delivery';
  address?: string;
  landmark?: string;
  pickupTime?: string;
  paymentMethod: string;
  paymentSenderName?: string;
  paymentReferenceNumber?: string;
  total: number;
  items: CartItem[];
  notes?: string;
}

// ─── Module-level cache shared across all hook instances ─────────────────────
let cachedOrders: AdminOrder[] = [];
let isCacheLoaded = false;
// Separate flags for read errors vs write - read errors don't block writes
let ordersTableReadFailed = false;
let isRealtimeConnected = false;
let hasReceivedRealtimeEvent = false;
let lastOrdersFetchAt = 0;
let globalPollInterval: ReturnType<typeof setInterval> | null = null;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
const subscribers = new Set<(orders: AdminOrder[]) => void>();
const moduleKnownOrderIds = new Set<string>();

// ─── Local storage helpers ────────────────────────────────────────────────────
const loadLocalOrders = (): AdminOrder[] => {
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

const saveLocalOrders = (orders: AdminOrder[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(orders));
  } catch {}
};

cachedOrders = loadLocalOrders();
cachedOrders.forEach((o) => moduleKnownOrderIds.add(o.id));
isCacheLoaded = true;

// ─── Notify all subscribed component instances ────────────────────────────────
const notifySubscribers = (newOrders: AdminOrder[]) => {
  cachedOrders = newOrders;
  subscribers.forEach((cb) => cb(newOrders));
};

// ─── Map a raw Supabase row to AdminOrder ─────────────────────────────────────
const mapRow = (d: any): AdminOrder => ({
  id: d.id,
  customerName: d.customer_name ?? d.customerName ?? '',
  contactNumber: d.contact_number ?? d.contactNumber ?? '',
  serviceType: d.service_type ?? d.serviceType ?? 'dine-in',
  address: d.address ?? undefined,
  landmark: d.landmark ?? undefined,
  pickupTime: d.pickup_time ?? d.pickupTime ?? undefined,
  paymentMethod: d.payment_method ?? d.paymentMethod ?? 'Cash on Delivery',
  paymentSenderName: d.payment_sender_name ?? d.paymentSenderName ?? undefined,
  paymentReferenceNumber: d.payment_reference_number ?? d.paymentReferenceNumber ?? undefined,
  total: Number(d.total) || 0,
  items: Array.isArray(d.items)
    ? d.items
    : typeof d.items === 'string'
    ? (() => { try { return JSON.parse(d.items); } catch { return []; } })()
    : [],
  notes: d.notes ?? undefined,
  status: (d.status as OrderStatus) ?? 'pending',
  createdAt: d.created_at ?? new Date().toISOString(),
  updatedAt: d.updated_at ?? new Date().toISOString(),
  riderName: d.rider_name ?? d.riderName ?? undefined,
  assignedAt: d.assigned_at ?? d.assignedAt ?? undefined,
});

// ─── Dispatch a cross-component new-order event ───────────────────────────────
const dispatchNewOrderEvent = (order: AdminOrder) => {
  window.dispatchEvent(
    new CustomEvent('afoodable_new_order_event', { detail: order })
  );
};

// ─── Set up Supabase Realtime subscription (once, module-level) ───────────────
const setupRealtimeSubscription = () => {
  if (!isSupabaseConfigured || realtimeChannel) return;

  realtimeChannel = supabase
    .channel('orders-realtime')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'orders' },
      (payload) => {
        hasReceivedRealtimeEvent = true;
        const newOrder = mapRow(payload.new);

        // Avoid duplicate alerts for orders this device just created
        if (moduleKnownOrderIds.has(newOrder.id)) return;
        moduleKnownOrderIds.add(newOrder.id);

        // Prepend to cache
        const updated = [newOrder, ...cachedOrders.filter((o) => o.id !== newOrder.id)];
        saveLocalOrders(updated);
        notifySubscribers(updated);

        // Fire the notification popup + ringtone
        dispatchNewOrderEvent(newOrder);
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders' },
      (payload) => {
        hasReceivedRealtimeEvent = true;
        const mapped = mapRow(payload.new);
        const exists = cachedOrders.some((o) => o.id === mapped.id);
        const updated = exists
          ? cachedOrders.map((o) => (o.id === mapped.id ? mapped : o))
          : [mapped, ...cachedOrders];
        saveLocalOrders(updated);
        notifySubscribers(updated);
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'orders' },
      (payload) => {
        hasReceivedRealtimeEvent = true;
        const updated = cachedOrders.filter((o) => o.id !== payload.old.id);
        saveLocalOrders(updated);
        notifySubscribers(updated);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        isRealtimeConnected = true;
        console.info('[Orders] Supabase Realtime connected ✓');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        isRealtimeConnected = false;
        hasReceivedRealtimeEvent = false;
        if (status === 'CHANNEL_ERROR') {
          console.warn('[Orders] Realtime channel error — fallback polling active');
        }
      }
    });
};

// ─── Hook ─────────────────────────────────────────────────────────────────────
export const useOrders = () => {
  const [orders, setOrders] = useState<AdminOrder[]>(cachedOrders);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Per-instance set of IDs this device already knows about (prevents self-notification)
  const selfKnownIdsRef = useRef<Set<string>>(new Set(cachedOrders.map((o) => o.id)));

  // ─── Fetch from Supabase ────────────────────────────────────────────────────
  const fetchOrders = useCallback(async (isInitial = false) => {
    if (!isSupabaseConfigured) {
      notifySubscribers(loadLocalOrders());
      return;
    }

    try {
      if (isInitial && cachedOrders.length === 0) setLoading(true);
      setError(null);

      const { data, error: fetchErr } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (fetchErr) {
        // Mark read as failed so we fall back to local, but DO NOT block writes
        ordersTableReadFailed = true;
        console.warn('[Orders] Supabase read error:', fetchErr.message);
        setError(fetchErr.message);
        notifySubscribers(loadLocalOrders());
        return;
      }

      ordersTableReadFailed = false;
      lastOrdersFetchAt = Date.now();

      if (data && Array.isArray(data)) {
        const mapped = data.map(mapRow);

        // Merge with local orders so anything saved locally but not yet in
        // Supabase (e.g. insert failed silently) is never wiped by a poll.
        const localOrders = loadLocalOrders();
        const remoteIds = new Set(mapped.map((o) => o.id));
        const localOnly = localOrders.filter((o) => !remoteIds.has(o.id));
        const merged = [...mapped, ...localOnly]
          .filter((o) => !isExpiredFinishedOrder(o, Date.now() - FINISHED_ORDER_RETENTION_MS))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        saveLocalOrders(merged);
        notifySubscribers(merged);
        // Keep known IDs up to date so we don't self-alert on existing rows
        merged.forEach((o) => {
          moduleKnownOrderIds.add(o.id);
          selfKnownIdsRef.current.add(o.id);
        });

        // Auto-delete finished orders older than 2 weeks from Supabase (throttled to 1x/hour)
        try {
          const lastCleanup = Number(localStorage.getItem(CLEANUP_TS_KEY) || 0);
          if (Date.now() - lastCleanup >= CLEANUP_CHECK_INTERVAL_MS) {
            localStorage.setItem(CLEANUP_TS_KEY, String(Date.now()));
            const cutoffIso = new Date(Date.now() - FINISHED_ORDER_RETENTION_MS).toISOString();
            void supabase
              .from('orders')
              .delete()
              .in('status', ['completed', 'cancelled'])
              .lt('updated_at', cutoffIso);
          }
        } catch {}
      }
    } catch (err) {
      console.warn('[Orders] Fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load orders');
      notifySubscribers(loadLocalOrders());
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── Mount / unmount ────────────────────────────────────────────────────────
  useEffect(() => {
    subscribers.add(setOrders);

    // Seed local state immediately from cache
    setOrders(cachedOrders);

    // Initial fetch from Supabase
    fetchOrders(true);

    // Set up Realtime subscription (creates it once at module level)
    setupRealtimeSubscription();

    // Cross-tab sync via storage events (same browser, different tabs)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY) {
        const fresh = loadLocalOrders();
        // Find orders we haven't seen yet
        fresh
          .filter((o) => !moduleKnownOrderIds.has(o.id) && o.status === 'pending')
          .forEach((o) => {
            moduleKnownOrderIds.add(o.id);
            selfKnownIdsRef.current.add(o.id);
            dispatchNewOrderEvent(o);
          });
        notifySubscribers(fresh);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    // Fallback polling: skip when tab is hidden; once Realtime has actually
    // delivered events, relax polling to 2 minutes, otherwise poll every 20s
    // so new orders still appear even if Realtime publication isn't active.
    if (!globalPollInterval) {
      globalPollInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        const minGap = isRealtimeConnected && hasReceivedRealtimeEvent ? 120_000 : 20_000;
        if (Date.now() - lastOrdersFetchAt < minGap) return;
        fetchOrders(false);
      }, 20_000);
    }

    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        !document.hidden &&
        Date.now() - lastOrdersFetchAt >= 10_000
      ) {
        fetchOrders(false);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      subscribers.delete(setOrders);
      window.removeEventListener('storage', handleStorageChange);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (subscribers.size === 0) {
        if (globalPollInterval) {
          clearInterval(globalPollInterval);
          globalPollInterval = null;
        }
        // Unsubscribe Realtime when no components are mounted
        if (realtimeChannel) {
          supabase.removeChannel(realtimeChannel);
          realtimeChannel = null;
          isRealtimeConnected = false;
          hasReceivedRealtimeEvent = false;
        }
      }
    };
  }, [fetchOrders]);

  // ─── Create order ───────────────────────────────────────────────────────────
  const createOrder = async (input: CreateOrderInput): Promise<AdminOrder> => {
    const now = new Date().toISOString();
    const orderId = `AB-${Math.floor(1000 + Math.random() * 9000)}`;

    const newOrder: AdminOrder = {
      id: orderId,
      ...input,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    // Add to local cache immediately so the customer sees confirmation
    const updated = [newOrder, ...cachedOrders];
    saveLocalOrders(updated);
    notifySubscribers(updated);

    // Mark as self-known so the Realtime INSERT event doesn't double-notify
    moduleKnownOrderIds.add(orderId);
    selfKnownIdsRef.current.add(orderId);

    // Fire same-tab popup immediately (admin might have this tab open too)
    dispatchNewOrderEvent(newOrder);

    // Persist to Supabase — always attempt this regardless of read errors
    if (isSupabaseConfigured) {
      try {
        const basePayload: Record<string, unknown> = {
          id: orderId,
          customer_name: input.customerName,
          contact_number: input.contactNumber,
          service_type: input.serviceType,
          address: input.address ?? null,
          landmark: input.landmark ?? null,
          pickup_time: input.pickupTime ?? null,
          payment_method: input.paymentMethod,
          total: input.total,
          items: input.items,
          notes: input.notes ?? null,
          status: 'pending',
          created_at: now,
          updated_at: now,
        };

        const fullPayload: Record<string, unknown> = {
          ...basePayload,
          payment_sender_name: input.paymentSenderName ?? null,
          payment_reference_number: input.paymentReferenceNumber ?? null,
        };

        const { error: insertErr } = await supabase.from('orders').insert(fullPayload);
        if (insertErr) {
          console.warn('[Orders] Supabase insert error:', insertErr.message);
          // Retry without optional payment verification columns in case DB schema
          // was created from an older setup script without those columns.
          const { error: fallbackErr } = await supabase.from('orders').insert(basePayload);
          if (fallbackErr) {
            console.warn('[Orders] Supabase fallback insert error:', fallbackErr.message);
          }
        }
      } catch (err) {
        console.warn('[Orders] Supabase insert exception:', err);
      }
    }

    return newOrder;
  };

  // ─── Update status ──────────────────────────────────────────────────────────
  const updateOrderStatus = async (id: string, status: OrderStatus) => {
    const now = new Date().toISOString();
    const updated = cachedOrders.map((o) =>
      o.id === id ? { ...o, status, updatedAt: now } : o
    );
    saveLocalOrders(updated);
    notifySubscribers(updated);

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('orders')
          .update({ status, updated_at: now })
          .eq('id', id);
      } catch (err) {
        console.warn('[Orders] Update status error:', err);
      }
    }
  };

  // ─── Assign order to a delivery rider ───────────────────────────────────────
  const assignOrderToRider = async (id: string, riderName: string) => {
    const now = new Date().toISOString();
    const updated = cachedOrders.map((o) =>
      o.id === id ? { ...o, riderName, assignedAt: now, updatedAt: now } : o
    );
    saveLocalOrders(updated);
    notifySubscribers(updated);

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('orders')
          .update({ rider_name: riderName, assigned_at: now, updated_at: now })
          .eq('id', id);
      } catch (err) {
        console.warn('[Orders] Assign rider error:', err);
      }
    }
  };

  // ─── Unassign order from a delivery rider ──────────────────────────────────
  const unassignOrderFromRider = async (id: string) => {
    const now = new Date().toISOString();
    const updated = cachedOrders.map((o) =>
      o.id === id ? { ...o, riderName: undefined, assignedAt: undefined, updatedAt: now } : o
    );
    saveLocalOrders(updated);
    notifySubscribers(updated);

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('orders')
          .update({ rider_name: null, assigned_at: null, updated_at: now })
          .eq('id', id);
      } catch (err) {
        console.warn('[Orders] Unassign rider error:', err);
      }
    }
  };

  // ─── Delete single order ────────────────────────────────────────────────────
  const deleteOrder = async (id: string) => {
    const updated = cachedOrders.filter((o) => o.id !== id);
    saveLocalOrders(updated);
    notifySubscribers(updated);

    if (isSupabaseConfigured) {
      try {
        await supabase.from('orders').delete().eq('id', id);
      } catch (err) {
        console.warn('[Orders] Delete error:', err);
      }
    }
  };

  // ─── Clear all orders ───────────────────────────────────────────────────────
  const clearAllOrders = async () => {
    saveLocalOrders([]);
    notifySubscribers([]);

    if (isSupabaseConfigured) {
      try {
        await supabase.from('orders').delete().neq('id', '');
      } catch (err) {
        console.warn('[Orders] Clear all error:', err);
      }
    }
  };

  return {
    orders,
    loading,
    error,
    createOrder,
    updateOrderStatus,
    assignOrderToRider,
    unassignOrderFromRider,
    deleteOrder,
    clearAllOrders,
    refetch: () => fetchOrders(false),
  };
};
