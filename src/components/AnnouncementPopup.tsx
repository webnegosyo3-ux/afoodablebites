import React, { useState } from 'react';
import { Info, Sparkles, AlertTriangle, CalendarX, X, Check, LucideIcon } from 'lucide-react';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { AnnouncementTone } from '../types';

const SEEN_KEY = 'afoodable_announcement_seen';

/** Shared tone visuals — reused by the admin manager's live preview. */
export const ANNOUNCEMENT_TONES: Record<
  AnnouncementTone,
  { icon: LucideIcon; label: string; card: string; badge: string; iconColor: string; button: string }
> = {
  info: {
    icon: Info,
    label: 'Announcement',
    card: 'border-blue-500/40',
    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    iconColor: 'text-blue-400',
    button: 'from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500',
  },
  promo: {
    icon: Sparkles,
    label: 'Promo',
    card: 'border-amber-500/40',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    iconColor: 'text-amber-400',
    button: 'from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500',
  },
  warning: {
    icon: AlertTriangle,
    label: 'Important',
    card: 'border-yellow-500/40',
    badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
    iconColor: 'text-yellow-400',
    button: 'from-yellow-500 to-amber-600 hover:from-yellow-400 hover:to-amber-500',
  },
  closed: {
    icon: CalendarX,
    label: 'Store Notice',
    card: 'border-red-500/40',
    badge: 'bg-red-500/15 text-red-300 border-red-500/30',
    iconColor: 'text-red-400',
    button: 'from-red-500 to-red-600 hover:from-red-400 hover:to-red-500',
  },
};

/**
 * Site-wide notice popup shown to customers when the owner enables an
 * announcement in the admin dashboard. Appears once per browser session and
 * re-appears automatically whenever the announcement content is updated.
 */
const AnnouncementPopup: React.FC = () => {
  const { announcement } = useAnnouncement();
  const [dismissed, setDismissed] = useState(false);

  let alreadySeen = false;
  try {
    alreadySeen = !!announcement.updatedAt && sessionStorage.getItem(SEEN_KEY) === announcement.updatedAt;
  } catch {}

  const hasContent = announcement.title.trim().length > 0 || announcement.message.trim().length > 0;
  const visible = announcement.enabled && hasContent && !dismissed && !alreadySeen;

  if (!visible) return null;

  const tone = ANNOUNCEMENT_TONES[announcement.tone] || ANNOUNCEMENT_TONES.info;
  const Icon = tone.icon;

  const handleClose = () => {
    setDismissed(true);
    try {
      if (announcement.updatedAt) sessionStorage.setItem(SEEN_KEY, announcement.updatedAt);
    } catch {}
  };

  const postedDate = announcement.updatedAt
    ? new Date(announcement.updatedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={announcement.title || 'Announcement'}
      onClick={handleClose}
    >
      <div
        className={`relative w-full max-w-md bg-zinc-900 border ${tone.card} rounded-3xl shadow-2xl overflow-hidden animate-scale-in`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Accent glow */}
        <div className={`absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl opacity-20 ${
          announcement.tone === 'closed' ? 'bg-red-500' : announcement.tone === 'info' ? 'bg-blue-500' : 'bg-amber-500'
        }`} />

        {/* Close button */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-3 right-3 z-10 p-2 rounded-full bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700 transition"
          aria-label="Close announcement"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative p-6 sm:p-7 space-y-4">
          {/* Badge */}
          <div className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full border text-[11px] font-black uppercase tracking-wider ${tone.badge}`}>
            <Icon className="w-3.5 h-3.5" />
            <span>{tone.label}</span>
          </div>

          {/* Icon + Title */}
          <div className="flex items-start space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-zinc-800 flex items-center justify-center flex-shrink-0">
              <Icon className={`w-6 h-6 ${tone.iconColor}`} />
            </div>
            {announcement.title.trim() && (
              <h2 className="text-xl font-extrabold text-white leading-tight pt-1.5">
                {announcement.title}
              </h2>
            )}
          </div>

          {/* Message */}
          {announcement.message.trim() && (
            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
              {announcement.message}
            </p>
          )}

          {/* Footer */}
          <div className="pt-1 space-y-2">
            <button
              type="button"
              onClick={handleClose}
              className={`w-full inline-flex items-center justify-center space-x-2 py-3 px-6 rounded-2xl bg-gradient-to-r ${tone.button} text-white font-bold shadow-lg transition active:scale-[0.98]`}
            >
              <Check className="w-4 h-4" />
              <span>Got it</span>
            </button>
            {postedDate && (
              <p className="text-center text-[10px] text-zinc-500 font-medium">Posted: {postedDate}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnnouncementPopup;
