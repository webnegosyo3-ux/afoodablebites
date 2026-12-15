import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { DeliveryLocation, SiteSetting, SiteSettings } from '../types';

const LOCAL_KEY = 'afoodable_site_settings_v1';
const CACHE_TS_KEY = 'afoodable_site_settings_ts_v1';
const CACHE_TTL_MS = 60 * 1000; // 1 minute
const SETTINGS_UPDATE_EVENT = 'afoodable_site_settings_updated';
let inFlightSettingsFetch: Promise<void> | null = null;
const SETTING_TYPES: Record<string, SiteSetting['type']> = {
  delivery_fee: 'number',
  free_delivery_enabled: 'boolean',
  free_delivery_threshold: 'number',
  delivery_locations: 'text',
};

const parseBoolean = (value: unknown): boolean => value === true || value === 'true';

const parseNonNegativeNumber = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const parseDeliveryLocations = (value: unknown): DeliveryLocation[] => {
  let parsed = value;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { return []; }
  }
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter(item => item && typeof item === 'object')
    .map((item, index) => ({
      id: typeof item.id === 'string' && item.id ? item.id : `location-${index}`,
      name: typeof item.name === 'string' ? item.name.trim() : '',
      fee: parseNonNegativeNumber(item.fee),
      active: item.active !== false,
    }))
    .filter(item => item.name.length > 0);
};

const serializeSettingValue = (id: string, value: unknown): string =>
  id === 'delivery_locations' ? JSON.stringify(value) : String(value);

export const DEFAULT_DELIVERY_LOCATIONS: DeliveryLocation[] = [
  { id: 'loc-brgy-banago', name: 'Brgy. Banago', fee: 30, active: true },
  { id: 'loc-barangay-1', name: 'Barangay 1', fee: 30, active: true },
  { id: 'loc-barangay-3', name: 'Barangay 3', fee: 30, active: true },
  { id: 'loc-1st-st-lacson', name: '1st street Lacson', fee: 35, active: true },
  { id: 'loc-2rd-st-lacson', name: '2rd street Lacson', fee: 35, active: true },
  { id: 'loc-3rd-st-lacson', name: '3rd street Lacson', fee: 35, active: true },
  { id: 'loc-4th-st-lacson', name: '4th street Lacson', fee: 35, active: true },
  { id: 'loc-5th-st-lacson', name: '5th street Lacson', fee: 30, active: true },
  { id: 'loc-6th-st-lacson', name: '6th street Lacson', fee: 30, active: true },
  { id: 'loc-7th-st-lacson', name: '7th street Lacson', fee: 30, active: true },
  { id: 'loc-8th-st-lacson', name: '8th street Lacson', fee: 30, active: true },
  { id: 'loc-9th-st-lacson', name: '9th street Lacson', fee: 30, active: true },
  { id: 'loc-10th-st-lacson', name: '10th street Lacson', fee: 30, active: true },
  { id: 'loc-11th-st-lacson', name: '11th street Lacson', fee: 30, active: true },
  { id: 'loc-12th-st-lacson', name: '12th street Lacson', fee: 25, active: true },
  { id: 'loc-13th-st-lacson', name: '13th street Lacson', fee: 25, active: true },
  { id: 'loc-14th-st-lacson', name: '14th street Lacson', fee: 10, active: true },
  { id: 'loc-15th-st-lacson', name: '15th street Lacson', fee: 10, active: true },
  { id: 'loc-16th-st-lacson', name: '16th street Lacson', fee: 10, active: true },
  { id: 'loc-17th-st-lacson', name: '17th street Lacson', fee: 20, active: true },
  { id: 'loc-18th-st-lacson', name: '18th street Lacson', fee: 20, active: true },
  { id: 'loc-19th-st-lacson', name: '19th street Lacson', fee: 25, active: true },
  { id: 'loc-20th-st-lacson', name: '20th street Lacson', fee: 30, active: true },
];

export const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'Afoodable Bites',
  site_logo: '/images/afodable-bites-logo.jpg',
  site_description: 'Always Serving Hot! Sizzling Specialties, Hearty Rice Meals, and Comfort Soups.',
  store_hours: '7:00 AM - 12:00 AM Daily',
  currency: '₱',
  currency_code: 'PHP',
  delivery_fee: 0,
  free_delivery_enabled: false,
  free_delivery_threshold: 0,
  delivery_locations: DEFAULT_DELIVERY_LOCATIONS,
};

const normalizeSettings = (settings?: Partial<SiteSettings> | null): SiteSettings => ({
  site_name: settings?.site_name || DEFAULT_SETTINGS.site_name,
  site_logo: settings?.site_logo || DEFAULT_SETTINGS.site_logo,
  site_description: settings?.site_description || DEFAULT_SETTINGS.site_description,
  store_hours: settings?.store_hours || DEFAULT_SETTINGS.store_hours,
  currency: settings?.currency || DEFAULT_SETTINGS.currency,
  currency_code: settings?.currency_code || DEFAULT_SETTINGS.currency_code,
  delivery_fee: parseNonNegativeNumber(settings?.delivery_fee),
  free_delivery_enabled: parseBoolean(settings?.free_delivery_enabled),
  free_delivery_threshold: parseNonNegativeNumber(settings?.free_delivery_threshold),
  delivery_locations: parseDeliveryLocations(settings?.delivery_locations),
});

const loadLocal = (): SiteSettings | null => {
  try {
    const s = localStorage.getItem(LOCAL_KEY);
    if (s) {
      const p = JSON.parse(s);
      if (p && p.site_name) return normalizeSettings(p);
    }
  } catch {}
  return null;
};

const saveLocal = (settings: SiteSettings) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(settings));
    localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
  } catch {}
};

export const useSiteSettings = () => {
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(
    loadLocal() ?? DEFAULT_SETTINGS
  );
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error,   setError]   = useState<string | null>(null);

  const persist = useCallback((s: SiteSettings) => {
    const normalized = normalizeSettings(s);
    saveLocal(normalized);
    setSiteSettings(normalized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SETTINGS_UPDATE_EVENT, { detail: normalized }));
    }
  }, []);

  const fetchSiteSettings = useCallback(async (force = false) => {
    if (!isSupabaseConfigured) {
      persist(loadLocal() ?? DEFAULT_SETTINGS);
      setLoading(false);
      return;
    }
    if (!force) {
      const local = loadLocal();
      const ts = Number(localStorage.getItem(CACHE_TS_KEY) || 0);
      if (local && local.delivery_locations.length > 0 && ts > 0 && Date.now() - ts < CACHE_TTL_MS) {
        setSiteSettings(local);
        setLoading(false);
        return;
      }
      if (inFlightSettingsFetch) {
        await inFlightSettingsFetch;
        const fresh = loadLocal();
        if (fresh) setSiteSettings(fresh);
        setLoading(false);
        return;
      }
    }
    const runFetch = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error } = await supabase
        .from('site_settings')
        .select('*')
        .order('id');

      if (error) throw error;

      if (!data || data.length === 0) {
        persist(loadLocal() ?? DEFAULT_SETTINGS);
        return;
      }

      const settingValue = (id: string) => data.find(s => s.id === id)?.value;
      const rawLocations = settingValue('delivery_locations');
      const parsedLocations = rawLocations !== undefined
        ? parseDeliveryLocations(rawLocations)
        : DEFAULT_DELIVERY_LOCATIONS;
      const remote = normalizeSettings({
        site_name:               settingValue('site_name'),
        site_logo:               settingValue('site_logo'),
        site_description:        settingValue('site_description'),
        store_hours:             settingValue('store_hours'),
        currency:                settingValue('currency'),
        currency_code:           settingValue('currency_code'),
        delivery_fee:            parseNonNegativeNumber(settingValue('delivery_fee')),
        free_delivery_enabled:   parseBoolean(settingValue('free_delivery_enabled')),
        free_delivery_threshold: parseNonNegativeNumber(settingValue('free_delivery_threshold')),
        delivery_locations:      parsedLocations.length > 0 || rawLocations !== undefined ? parsedLocations : DEFAULT_DELIVERY_LOCATIONS,
      });
      persist(remote);
    } catch (err) {
      console.warn('[SiteSettings] Fetch error, using local cache:', err);
      const local = loadLocal();
      if (local) persist(local);
      setError(err instanceof Error ? err.message : 'Using cached settings');
    } finally {
      setLoading(false);
    }
    };
    inFlightSettingsFetch = runFetch();
    try {
      await inFlightSettingsFetch;
    } finally {
      inFlightSettingsFetch = null;
    }
  }, [persist]);

  useEffect(() => { fetchSiteSettings(); }, [fetchSiteSettings]);

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== LOCAL_KEY) return;
      const local = loadLocal();
      if (local) setSiteSettings(local);
    };

    const handleCustomUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteSettings>).detail;
      if (detail) setSiteSettings(normalizeSettings(detail));
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(SETTINGS_UPDATE_EVENT, handleCustomUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(SETTINGS_UPDATE_EVENT, handleCustomUpdate);
    };
  }, []);

  const updateSiteSetting = async (id: keyof SiteSettings, value: SiteSettings[keyof SiteSettings]) => {
    // Optimistic local update
    const updated = normalizeSettings({ ...siteSettings, [id]: value });
    persist(updated);

    if (isSupabaseConfigured) {
      try {
        setError(null);
        const { error } = await supabase
          .from('site_settings')
          .upsert({ id, value: serializeSettingValue(id, value), type: SETTING_TYPES[id] || 'text', updated_at: new Date().toISOString() }, { onConflict: 'id' });
        if (error) throw error;
      } catch (err) {
        console.warn('[SiteSettings] Supabase update error — saved locally:', err);
        setError(err instanceof Error ? err.message : 'Saved locally only');
      }
    }
  };

  const updateSiteSettings = async (updates: Partial<SiteSettings>) => {
    const updated = normalizeSettings({ ...siteSettings, ...updates });
    persist(updated);

    if (isSupabaseConfigured) {
      try {
        setError(null);
        for (const [id, value] of Object.entries(updates)) {
          if (value !== undefined) {
            const { error } = await supabase
              .from('site_settings')
              .upsert({ id, value: serializeSettingValue(id, value), type: SETTING_TYPES[id] || 'text', updated_at: new Date().toISOString() }, { onConflict: 'id' });
            if (error) throw error;
          }
        }
      } catch (err) {
        console.warn('[SiteSettings] Supabase bulk update error — saved locally:', err);
        setError(err instanceof Error ? err.message : 'Saved locally only');
      }
    }
  };

  return {
    siteSettings,
    loading,
    error,
    updateSiteSetting,
    updateSiteSettings,
    refetch: () => fetchSiteSettings(true),
  };
};
