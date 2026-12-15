import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { WelcomePageConfig, WelcomeSlide } from '../types';

export const DEFAULT_WELCOME_CONFIG: WelcomePageConfig = {
  tagline: 'Always Serving Hot!',
  buttonText: 'TAP TO ORDER',
  slideDuration: 3500,
  autoSlide: true,
  slides: [
    {
      id: 'slide-1',
      badge: '🎉 WEEKEND BARKADA PROMO',
      badgeColor: 'bg-red-600 text-white',
      title: 'Barkada Feast Special',
      subtitle: 'Order 3 Sizzling Meals & Get 1 Free Drink + Mushroom Soup!',
      tagline: 'Available every Saturday & Sunday',
      image: ''
    },
    {
      id: 'slide-2',
      badge: '⏰ LUNCH RUSH HOUR',
      badgeColor: 'bg-amber-500 text-black',
      title: 'Lunch Sizzler Combo',
      subtitle: 'Sizzling Pork Sisig + Extra Garlic Rice & Cold Drink for only ₱149!',
      tagline: '11:00 AM to 2:00 PM Daily',
      image: ''
    },
    {
      id: 'slide-3',
      badge: '🎓 STUDENT BUDGET PROMO',
      badgeColor: 'bg-emerald-600 text-white',
      title: 'Budget Bites Meal',
      subtitle: 'Steamed Siomai Rice + Cold House Blend Iced Tea for ₱89 Only!',
      tagline: 'Pang-masa sarap everyday',
      image: ''
    },
    {
      id: 'slide-4',
      badge: '🎸 RESTO EVENT NIGHT',
      badgeColor: 'bg-purple-600 text-white',
      title: 'Live Acoustic Dinner Nights',
      subtitle: 'Chill and enjoy your hot sizzling favorites with live acoustic music!',
      tagline: 'Every Friday & Saturday • 6:00 PM onwards',
      image: ''
    },
    {
      id: 'slide-5',
      badge: '🍱 PARTY TRAYS & CATERING',
      badgeColor: 'bg-orange-600 text-white',
      title: 'Events & Party Trays',
      subtitle: 'Large pans of Sizzling Sisig, Stir-Fry & Chicken Fillet for your celebrations!',
      tagline: 'Book your orders in advance',
      image: ''
    }
  ]
};

const LOCAL_STORAGE_KEY = 'afoodable_welcome_config_v1';
const WELCOME_UPDATE_EVENT = 'afoodable_welcome_config_updated';

export const useWelcomePage = () => {
  const [config, setConfig] = useState<WelcomePageConfig>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
          const btnText = parsed.buttonText === 'ORDER NOW' ? 'TAP TO ORDER' : (parsed.buttonText || 'TAP TO ORDER');
          return {
            ...DEFAULT_WELCOME_CONFIG,
            ...parsed,
            buttonText: btnText
          };
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_WELCOME_CONFIG;
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync to database if Supabase is active
  const persistConfig = useCallback(async (newConfig: WelcomePageConfig) => {
    setConfig(newConfig);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newConfig));
    } catch (storageErr) {
      console.warn('localStorage save warning for welcome_page_config:', storageErr);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(WELCOME_UPDATE_EVENT, { detail: newConfig }));
    }

    if (isSupabaseConfigured) {
      try {
        setError(null);
        const payload = {
          id: 'welcome_page_config',
          value: JSON.stringify(newConfig),
          type: 'text',
          description: 'Welcome page promotional slides and display configurations',
          updated_at: new Date().toISOString()
        };

        const { error: upsertErr } = await supabase
          .from('site_settings')
          .upsert(payload, { onConflict: 'id' });

        if (upsertErr) {
          console.warn('Supabase upsert warning for welcome_page_config:', upsertErr);
          setError(upsertErr.message);
        }
      } catch (err) {
        console.error('Error saving welcome config:', err);
        setError(err instanceof Error ? err.message : 'Failed to save welcome page config');
        throw err;
      }
    }
  }, []);

  const fetchFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      setLoading(true);
      setError(null);
      const { data, error } = await supabase
        .from('site_settings')
        .select('*')
        .eq('id', 'welcome_page_config')
        .maybeSingle();

      if (error) {
        console.warn('Could not fetch welcome_page_config from Supabase:', error);
        return;
      }

      if (data && data.value) {
        const parsed = JSON.parse(data.value);
        if (parsed && Array.isArray(parsed.slides)) {
          const merged: WelcomePageConfig = {
            ...DEFAULT_WELCOME_CONFIG,
            ...parsed
          };
          setConfig(merged);
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
          } catch {}
        }
      }
    } catch (err) {
      console.warn('Error reading welcome config from Supabase:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFromSupabase();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && Array.isArray(parsed.slides)) {
            setConfig({ ...DEFAULT_WELCOME_CONFIG, ...parsed });
          }
        } catch {}
      }
    };

    const handleCustomUpdate = (e: Event) => {
      const detail = (e as CustomEvent<WelcomePageConfig>).detail;
      if (detail && Array.isArray(detail.slides)) {
        setConfig({ ...DEFAULT_WELCOME_CONFIG, ...detail });
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(WELCOME_UPDATE_EVENT, handleCustomUpdate);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(WELCOME_UPDATE_EVENT, handleCustomUpdate);
    };
  }, [fetchFromSupabase]);

  const updateConfig = async (newConfig: Partial<WelcomePageConfig>) => {
    const updated: WelcomePageConfig = {
      ...config,
      ...newConfig
    };
    await persistConfig(updated);
  };

  const addSlide = async (newSlide: Omit<WelcomeSlide, 'id'>) => {
    const slideWithId: WelcomeSlide = {
      ...newSlide,
      id: `slide-${Date.now()}`
    };
    const updated: WelcomePageConfig = {
      ...config,
      slides: [...config.slides, slideWithId]
    };
    await persistConfig(updated);
    return slideWithId;
  };

  const updateSlide = async (id: string, updates: Partial<WelcomeSlide>) => {
    const updatedSlides = config.slides.map((s) => 
      s.id === id ? { ...s, ...updates } : s
    );
    const updated: WelcomePageConfig = {
      ...config,
      slides: updatedSlides
    };
    await persistConfig(updated);
  };

  const deleteSlide = async (id: string) => {
    if (config.slides.length <= 1) {
      throw new Error('You must have at least one slide on the welcome page.');
    }
    const updatedSlides = config.slides.filter((s) => s.id !== id);
    const updated: WelcomePageConfig = {
      ...config,
      slides: updatedSlides
    };
    await persistConfig(updated);
  };

  const reorderSlides = async (newSlides: WelcomeSlide[]) => {
    const updated: WelcomePageConfig = {
      ...config,
      slides: newSlides
    };
    await persistConfig(updated);
  };

  const resetToDefaults = async () => {
    await persistConfig(DEFAULT_WELCOME_CONFIG);
  };

  return {
    config,
    loading,
    error,
    updateConfig,
    addSlide,
    updateSlide,
    deleteSlide,
    reorderSlides,
    resetToDefaults,
    refetch: fetchFromSupabase
  };
};
