import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { MenuItem, AddOn } from '../types';
import { DEFAULT_MENU_ITEMS } from '../data/defaultMenu';

const LOCAL_KEY = 'afoodable_menu_items_v2'; // bumped from v1 — clears old cached images
const MENU_CACHE_TS_KEY = 'afoodable_menu_items_ts_v2';
const MENU_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MENU_UPDATE_EVENT = 'afoodable_menu_updated';
let inFlightMenuFetch: Promise<void> | null = null;

// ── localStorage helpers ──────────────────────────────────────────────────────
const loadLocal = (): MenuItem[] | null => {
  try {
    const s = localStorage.getItem(LOCAL_KEY);
    if (s) {
      const p = JSON.parse(s);
      if (Array.isArray(p) && p.length > 0) return p;
    }
  } catch (e) {
    console.warn('[Menu] Failed to parse local menu storage:', e);
  }
  return null;
};

const saveLocal = (items: MenuItem[]) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
    localStorage.setItem(MENU_CACHE_TS_KEY, String(Date.now()));
  } catch (err: any) {
    console.warn('[Menu] Storage save notice:', err);
    // If quota exceeded, try cleaning up or saving essential fields
    if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
      try {
        // Strip out any redundant historical data and retry
        localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
      } catch {}
    }
  }
};

// ── Row mapper ────────────────────────────────────────────────────────────────
const mapRow = (item: any): MenuItem => {
  const now = new Date();
  const discountStart = item.discount_start_date ? new Date(item.discount_start_date) : null;
  const discountEnd   = item.discount_end_date   ? new Date(item.discount_end_date)   : null;
  const isDiscountActive =
    Boolean(item.discount_active) &&
    (!discountStart || now >= discountStart) &&
    (!discountEnd   || now <= discountEnd);
  const effectivePrice =
    isDiscountActive && item.discount_price ? Number(item.discount_price) : Number(item.base_price ?? item.basePrice);

  return {
    id:               item.id,
    name:             item.name,
    description:      item.description,
    basePrice:        Number(item.base_price ?? item.basePrice),
    category:         item.category,
    popular:          item.popular ?? false,
    available:        item.available ?? true,
    image:            item.image_url ?? item.image ?? undefined,
    discountPrice:    item.discount_price ? Number(item.discount_price) : (item.discountPrice ? Number(item.discountPrice) : undefined),
    discountStartDate:item.discount_start_date ?? item.discountStartDate ?? undefined,
    discountEndDate:  item.discount_end_date   ?? item.discountEndDate   ?? undefined,
    discountActive:   item.discount_active     ?? item.discountActive    ?? false,
    effectivePrice,
    isOnDiscount:     isDiscountActive,
    updatedAt:        item.updated_at ?? item.updatedAt ?? undefined,
    variations: (item.variations ?? []).map((v: any) => ({
      id: v.id, name: v.name, price: Number(v.price), image: v.image ?? undefined
    })),
    addOns: (item.add_ons ?? item.addOns ?? []).map((a: any) => ({
      id: a.id, name: a.name, price: Number(a.price), category: a.category
    })),
  };
};

// ── Add-on persistence ─────────────────────────────────────────────────────────
// Keeps the `add_ons` table in sync with an item's add-on list. Without this,
// add-ons removed in the admin never get deleted from the DB and keep showing
// up on the storefront "Customize" screen.
const syncItemAddOns = async (menuItemId: string, addOns: AddOn[] = []) => {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('add_ons').delete().eq('menu_item_id', menuItemId);
    if (addOns.length > 0) {
      const { error } = await supabase
        .from('add_ons')
        .upsert(
          addOns.map(a => ({
            id: a.id,
            menu_item_id: menuItemId,
            name: a.name,
            price: a.price,
            category: a.category || 'Add-ons',
          })),
          { onConflict: 'id' }
        );
      if (error) console.warn('[Menu] add-on upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[Menu] add-on sync error:', err);
  }
};

// ── Hook ──────────────────────────────────────────────────────────────────────
export const useMenu = () => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => {
    return loadLocal() ?? DEFAULT_MENU_ITEMS;
  });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const isMountedRef = useRef(true);

  // Push items to state + localStorage + notify other components in same & other tabs
  const persist = useCallback((items: MenuItem[]) => {
    saveLocal(items);
    setMenuItems(items);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MENU_UPDATE_EVENT, { detail: items }));
    }
  }, []);

  const fetchMenuItems = useCallback(async (force = false) => {
    if (!isSupabaseConfigured) {
      const local = loadLocal();
      persist(local ?? DEFAULT_MENU_ITEMS);
      return;
    }

    if (!force) {
      const local = loadLocal();
      const ts = Number(localStorage.getItem(MENU_CACHE_TS_KEY) || 0);
      if (local && ts > 0 && Date.now() - ts < MENU_CACHE_TTL_MS) {
        setMenuItems(local);
        return;
      }
      if (inFlightMenuFetch) {
        await inFlightMenuFetch;
        const fresh = loadLocal();
        if (fresh && isMountedRef.current) setMenuItems(fresh);
        return;
      }
    }

    const runFetch = async () => {
    try {
      setLoading(true);

      // ── Step 1: fetch menu_items alone (no joins) ────────────────────────
      // Joining variations/add_ons via the PostgREST embed syntax causes a
      // 500 when the FK relationship isn't registered in the schema cache.
      // We fetch them in separate, independent queries instead.
      const { data: items, error: itemsError } = await supabase
        .from('menu_items')
        .select('*')
        .order('created_at', { ascending: true });

      if (itemsError) throw itemsError;

      if (!items || items.length === 0) {
        const local = loadLocal();
        persist(local ?? DEFAULT_MENU_ITEMS);
        return;
      }

      // ── Step 2: fetch variations (best-effort — ignore if table missing) ─
      let variationsMap: Record<string, any[]> = {};
      try {
        const { data: vars } = await supabase
          .from('variations')
          .select('*');
        if (vars) {
          vars.forEach(v => {
            if (!variationsMap[v.menu_item_id]) variationsMap[v.menu_item_id] = [];
            variationsMap[v.menu_item_id].push(v);
          });
        }
      } catch { /* table missing or permission error — skip */ }

      // ── Step 3: fetch add_ons (best-effort) ──────────────────────────────
      let addOnsMap: Record<string, any[]> = {};
      try {
        const { data: addons } = await supabase
          .from('add_ons')
          .select('*');
        if (addons) {
          addons.forEach(a => {
            if (!addOnsMap[a.menu_item_id]) addOnsMap[a.menu_item_id] = [];
            addOnsMap[a.menu_item_id].push(a);
          });
        }
      } catch { /* table missing or permission error — skip */ }

      // ── Step 4: attach variations + add_ons to each item, then map ───────
      const enriched = items.map(item => ({
        ...item,
        variations: variationsMap[item.id] ?? [],
        add_ons:    addOnsMap[item.id]    ?? [],
      }));

      const formatted = enriched.map(mapRow);
      const local = loadLocal() ?? [];
      const localMap = new Map(local.map(i => [i.id, i]));

      // Prefer real uploaded images (Supabase Storage / data URLs) over seeded Unsplash placeholders
      const merged = formatted.map(remoteItem => {
        const localItem = localMap.get(remoteItem.id);
        const localImg  = localItem?.image;
        const remoteImg = remoteItem.image;
        const isRemoteUnsplash = Boolean(remoteImg && remoteImg.includes('images.unsplash.com'));

        if (isRemoteUnsplash) {
          // Never show seeded Unsplash stock photos if we have a real local image, otherwise clear it
          if (localImg && !localImg.includes('images.unsplash.com')) {
            return { ...remoteItem, image: localImg };
          }
          return { ...remoteItem, image: undefined };
        }

        if (remoteImg) return remoteItem;
        return localImg && !localImg.includes('images.unsplash.com')
          ? { ...remoteItem, image: localImg }
          : remoteItem;
      });

      // Keep local-only items (not yet synced to Supabase)
      const remoteIds = new Set(formatted.map(i => i.id));
      const localOnly = local.filter(i => !remoteIds.has(i.id));

      persist([...merged, ...localOnly]);
      setError(null);
    } catch (err) {
      console.warn('[Menu] Fetch error, using local cache:', err);
      const local = loadLocal();
      if (local) persist(local);
      setError(err instanceof Error ? err.message : 'Using cached menu');
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
    };

    inFlightMenuFetch = runFetch();
    try {
      await inFlightMenuFetch;
    } finally {
      inFlightMenuFetch = null;
    }
  }, [persist]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchMenuItems();

    // Listen to changes across tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LOCAL_KEY) {
        const fresh = loadLocal();
        if (fresh) setMenuItems(fresh);
      }
    };

    // Listen to changes within same tab (e.g. AdminDashboard saving -> Menu viewing)
    const handleCustomUpdate = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setMenuItems(e.detail);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(MENU_UPDATE_EVENT, handleCustomUpdate);

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(MENU_UPDATE_EVENT, handleCustomUpdate);
    };
  }, [fetchMenuItems]);

  // ── Add ─────────────────────────────────────────────────────────────────────
  const addMenuItem = async (item: Omit<MenuItem, 'id'>) => {
    const now = new Date().toISOString();
    const tempId = `item-${Date.now()}`;
    const newItem: MenuItem = { 
      ...item, 
      id: tempId,
      updatedAt: now,
      effectivePrice: (item.discountActive && item.discountPrice) ? item.discountPrice : item.basePrice,
      isOnDiscount: Boolean(item.discountActive)
    } as MenuItem;

    // Optimistic local save
    const currentList = loadLocal() ?? menuItems;
    const updated = [...currentList, newItem];
    persist(updated);

    if (isSupabaseConfigured) {
      try {
        const imageForSupabase =
          item.image && item.image.startsWith('data:')
            ? null
            : (item.image || null);

        const { data, error: insertError } = await supabase
          .from('menu_items')
          .upsert({
            id:                 newItem.id,
            name:               item.name,
            description:        item.description,
            base_price:         item.basePrice,
            category:           item.category,
            popular:            item.popular    || false,
            available:          item.available  ?? true,
            image_url:          imageForSupabase,
            discount_price:     item.discountPrice     || null,
            discount_start_date:item.discountStartDate || null,
            discount_end_date:  item.discountEndDate   || null,
            discount_active:    item.discountActive    || false,
            updated_at:         now,
          }, { onConflict: 'id' })
          .select()
          .single();

        if (insertError) {
          console.warn('[Menu] Supabase insert warning:', insertError.message);
        } else if (data) {
          const withRealId = updated.map(i => i.id === tempId ? { ...newItem, id: data.id } : i);
          persist(withRealId);
          await syncItemAddOns(data.id, newItem.addOns);
          return data;
        }
      } catch (err) {
        console.warn('[Menu] Supabase insert error — saved locally:', err);
      }
    }
    return newItem;
  };

  // ── Update ───────────────────────────────────────────────────────────────────
  const updateMenuItem = async (id: string, updates: Partial<MenuItem>) => {
    const now = new Date().toISOString();
    const currentList = loadLocal() ?? menuItems;

    // Optimistic local update
    const updated = currentList.map(item => {
      if (item.id === id) {
        const isDiscountActive = updates.discountActive !== undefined ? updates.discountActive : item.discountActive;
        const discountPrice = updates.discountPrice !== undefined ? updates.discountPrice : item.discountPrice;
        const basePrice = updates.basePrice !== undefined ? updates.basePrice : item.basePrice;
        const effectivePrice = (isDiscountActive && discountPrice) ? discountPrice : basePrice;

        return {
          ...item,
          ...updates,
          effectivePrice,
          isOnDiscount: Boolean(isDiscountActive),
          updatedAt: now
        };
      }
      return item;
    });

    persist(updated);

    if (isSupabaseConfigured) {
      try {
        const targetItem = updated.find(i => i.id === id);
        if (!targetItem) return;

        // Use UPSERT so existing default items (e.g. sizzling-pork-sisig) are inserted/updated cleanly
        // Skip base64 images — too large for Supabase; kept in localStorage only
        const imageForSupabase =
          targetItem.image && targetItem.image.startsWith('data:')
            ? null
            : (targetItem.image || null);

        const { error: upsertError } = await supabase
          .from('menu_items')
          .upsert({
            id:                 targetItem.id,
            name:               targetItem.name,
            description:        targetItem.description,
            base_price:         targetItem.basePrice,
            category:           targetItem.category,
            popular:            targetItem.popular    || false,
            available:          targetItem.available  ?? true,
            image_url:          imageForSupabase,
            discount_price:     targetItem.discountPrice     || null,
            discount_start_date:targetItem.discountStartDate || null,
            discount_end_date:  targetItem.discountEndDate   || null,
            discount_active:    targetItem.discountActive    || false,
            updated_at:         now,
          }, { onConflict: 'id' });

        if (upsertError) {
          console.warn('[Menu] Supabase upsert error:', upsertError.message);
        }

        // Only re-sync add-ons when the save actually changes them, so
        // availability/category toggles don't needlessly rewrite the table.
        if (updates.addOns !== undefined) {
          await syncItemAddOns(targetItem.id, targetItem.addOns);
        }
      } catch (err) {
        console.warn('[Menu] Supabase update error — saved locally:', err);
      }
    }
  };

  // ── Delete ───────────────────────────────────────────────────────────────────
  const deleteMenuItem = async (id: string) => {
    const currentList = loadLocal() ?? menuItems;
    const deletedItem = currentList.find(i => i.id === id);
    let updated = currentList.filter(i => i.id !== id);

    // Deleting an add-on item (Add-ons & Extras) must also strip the matching
    // add-on from every meal, otherwise it keeps appearing in "Customize".
    const removedAddOnName = deletedItem?.name?.trim().toLowerCase();
    if (deletedItem?.category === 'add-ons' && removedAddOnName) {
      updated = updated.map(item => {
        if (!item.addOns?.length) return item;
        const remaining = item.addOns.filter(
          a => a.name.trim().toLowerCase() !== removedAddOnName
        );
        return remaining.length === item.addOns.length ? item : { ...item, addOns: remaining };
      });
    }

    persist(updated);

    if (isSupabaseConfigured) {
      try {
        const { error: deleteError } = await supabase
          .from('menu_items')
          .delete()
          .eq('id', id);
        if (deleteError) {
          console.warn('[Menu] Supabase delete error:', deleteError.message);
        }

        if (deletedItem?.category === 'add-ons' && deletedItem.name) {
          const { error: addOnDeleteError } = await supabase
            .from('add_ons')
            .delete()
            .ilike('name', deletedItem.name.trim());
          if (addOnDeleteError) {
            console.warn('[Menu] Supabase add-on delete error:', addOnDeleteError.message);
          }
        }
      } catch (err) {
        console.warn('[Menu] Supabase delete error:', err);
      }
    }
  };

  // ── Toggle availability ───────────────────────────────────────────────────────
  const toggleAvailability = async (id: string, available: boolean) => {
    await updateMenuItem(id, { available });
  };

  return {
    menuItems,
    loading,
    error,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleAvailability,
    refetch: () => fetchMenuItems(true),
  };
};
