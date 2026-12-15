import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Rider } from '../types';

const STORAGE_KEY = 'afoodable_riders_v1';

/** Only two delivery rider accounts are allowed. */
export const MAX_RIDERS = 2;

const loadLocalRiders = (): Rider[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

const saveLocalRiders = (riders: Rider[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(riders));
  } catch {}
};

const mapRow = (d: any): Rider => ({
  id: d.id,
  name: d.name ?? '',
  password: d.password ?? '',
  createdAt: d.created_at ?? d.createdAt ?? new Date().toISOString(),
});

export const useRiders = () => {
  const [riders, setRiders] = useState<Rider[]>(loadLocalRiders);
  const [loading, setLoading] = useState(false);

  const persist = (next: Rider[]) => {
    saveLocalRiders(next);
    setRiders(next);
  };

  const fetchRiders = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setRiders(loadLocalRiders());
      return;
    }
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('riders')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) {
        console.warn('[Riders] Supabase read error:', error.message);
        setRiders(loadLocalRiders());
        return;
      }

      if (data && Array.isArray(data)) {
        const mapped = data.map(mapRow);
        saveLocalRiders(mapped);
        setRiders(mapped);
      }
    } catch (err) {
      console.warn('[Riders] Fetch error:', err);
      setRiders(loadLocalRiders());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRiders();
  }, [fetchRiders]);

  const addRider = async (name: string, password: string): Promise<Rider | null> => {
    if (riders.length >= MAX_RIDERS) return null;

    const rider: Rider = {
      id: `rider-${Date.now()}`,
      name: name.trim(),
      password,
      createdAt: new Date().toISOString(),
    };

    persist([...riders, rider]);

    if (isSupabaseConfigured) {
      try {
        await supabase.from('riders').insert({
          id: rider.id,
          name: rider.name,
          password: rider.password,
          created_at: rider.createdAt,
        });
      } catch (err) {
        console.warn('[Riders] Supabase insert error:', err);
      }
    }

    return rider;
  };

  const updateRider = async (id: string, updates: Partial<Omit<Rider, 'id'>>) => {
    const next = riders.map(r => (r.id === id ? { ...r, ...updates } : r));
    persist(next);

    if (isSupabaseConfigured) {
      try {
        const payload: Record<string, unknown> = {};
        if (updates.name !== undefined) payload.name = updates.name.trim();
        if (updates.password !== undefined) payload.password = updates.password;
        if (Object.keys(payload).length > 0) {
          await supabase.from('riders').update(payload).eq('id', id);
        }
      } catch (err) {
        console.warn('[Riders] Supabase update error:', err);
      }
    }
  };

  const deleteRider = async (id: string) => {
    persist(riders.filter(r => r.id !== id));

    if (isSupabaseConfigured) {
      try {
        await supabase.from('riders').delete().eq('id', id);
      } catch (err) {
        console.warn('[Riders] Supabase delete error:', err);
      }
    }
  };

  return { riders, loading, addRider, updateRider, deleteRider, refetch: fetchRiders };
};
