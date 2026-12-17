import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Announcement, AnnouncementTone } from '../types';

const LOCAL_KEY = 'afoodable_announcement_v1';
const UPDATE_EVENT = 'afoodable_announcement_updated';
// Stored as a single row in the existing site_settings table — no new table needed.
const ROW_ID = 'announcement';

const TONES: AnnouncementTone[] = ['info', 'promo', 'warning', 'closed'];

export const DEFAULT_ANNOUNCEMENT: Announcement = {
  enabled: false,
  title: '',
  message: '',
  tone: 'info',
  updatedAt: '',
};

const normalize = (raw: unknown): Announcement => {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tone = TONES.includes(a.tone as AnnouncementTone) ? (a.tone as AnnouncementTone) : 'info';
  return {
    enabled: a.enabled === true || a.enabled === 'true',
    title: typeof a.title === 'string' ? a.title : '',
    message: typeof a.message === 'string' ? a.message : '',
    tone,
    updatedAt: typeof a.updatedAt === 'string' ? a.updatedAt : '',
  };
};

const loadLocal = (): Announcement => {
  try {
    const saved = localStorage.getItem(LOCAL_KEY);
    if (saved) return normalize(JSON.parse(saved));
  } catch {}
  return DEFAULT_ANNOUNCEMENT;
};

const saveLocal = (announcement: Announcement) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(announcement));
  } catch {}
};

export const useAnnouncement = () => {
  const [announcement, setAnnouncement] = useState<Announcement>(loadLocal);
  const [loading, setLoading] = useState(false);

  const persist = useCallback((next: Announcement) => {
    saveLocal(next);
    setAnnouncement(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: next }));
    }
  }, []);

  const fetchAnnouncement = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAnnouncement(loadLocal());
      return;
    }
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('id', ROW_ID)
        .limit(1);

      if (error) {
        console.warn('[Announcement] Supabase read error:', error.message);
        return;
      }

      const row = data && data[0];
      if (row?.value) {
        try {
          persist(normalize(JSON.parse(row.value)));
        } catch {
          /* ignore malformed payload */
        }
      }
    } catch (err) {
      console.warn('[Announcement] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [persist]);

  useEffect(() => {
    fetchAnnouncement();
  }, [fetchAnnouncement]);

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== LOCAL_KEY) return;
      setAnnouncement(loadLocal());
    };
    const handleCustomUpdate = (event: Event) => {
      const detail = (event as CustomEvent<Announcement>).detail;
      if (detail) setAnnouncement(normalize(detail));
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(UPDATE_EVENT, handleCustomUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(UPDATE_EVENT, handleCustomUpdate);
    };
  }, []);

  const saveAnnouncement = async (updates: Partial<Announcement>): Promise<Announcement> => {
    const next = normalize({ ...announcement, ...updates, updatedAt: new Date().toISOString() });
    persist(next);

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('site_settings')
          .upsert(
            { id: ROW_ID, value: JSON.stringify(next), type: 'text', updated_at: next.updatedAt },
            { onConflict: 'id' }
          );
      } catch (err) {
        console.warn('[Announcement] Supabase save error — saved locally:', err);
      }
    }

    return next;
  };

  return { announcement, loading, saveAnnouncement, refetch: fetchAnnouncement };
};
