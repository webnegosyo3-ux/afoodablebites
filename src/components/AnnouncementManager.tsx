import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Save, Menu, Megaphone, X, Power, Check, AlertTriangle, Lock
} from 'lucide-react';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { ANNOUNCEMENT_TONES } from './AnnouncementPopup';
import { AnnouncementTone } from '../types';

interface AnnouncementManagerProps {
  onBack: () => void;
  onOpenSlideMenu?: () => void;
}

const inputCls =
  'w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent transition';
const labelCls = 'block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5';

const TONE_ORDER: AnnouncementTone[] = ['info', 'promo', 'warning', 'closed'];

const AnnouncementManager: React.FC<AnnouncementManagerProps> = ({ onBack, onOpenSlideMenu }) => {
  const { announcement, saveAnnouncement } = useAnnouncement();

  const [title, setTitle] = useState(announcement.title);
  const [message, setMessage] = useState(announcement.message);
  const [tone, setTone] = useState<AnnouncementTone>(announcement.tone);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Re-sync the form whenever the stored announcement changes (load / save).
  useEffect(() => {
    setTitle(announcement.title);
    setMessage(announcement.message);
    setTone(announcement.tone);
  }, [announcement.updatedAt]);

  const hasContent = title.trim().length > 0 || message.trim().length > 0;

  const handleSave = async () => {
    setIsSaving(true);
    setError('');
    await saveAnnouncement({ title: title.trim(), message: message.trim(), tone });
    setIsSaving(false);
    setFeedback('Saved successfully.');
    setTimeout(() => setFeedback(''), 2500);
  };

  const handleToggle = async () => {
    const nextEnabled = !announcement.enabled;
    if (nextEnabled && !hasContent) {
      setError('Add a title or a message first before turning the popup on.');
      return;
    }
    setError('');
    await saveAnnouncement({ title: title.trim(), message: message.trim(), tone, enabled: nextEnabled });
    setFeedback(nextEnabled ? 'Popup is now ON — customers cannot order until it is turned off.' : 'Popup closed. Customers can order again.');
    setTimeout(() => setFeedback(''), 2500);
  };

  const previewTone = ANNOUNCEMENT_TONES[tone] || ANNOUNCEMENT_TONES.info;
  const PreviewIcon = previewTone.icon;

  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-16">
      {/* Top Navbar */}
      <div className="bg-zinc-900 border-b border-zinc-800 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
            <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
              {onOpenSlideMenu && (
                <button
                  type="button"
                  onClick={onOpenSlideMenu}
                  className="p-1.5 sm:p-2 bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 rounded-xl transition active:scale-95 flex-shrink-0"
                  title="Open Navigation Menu"
                  aria-label="Open slide menu"
                >
                  <Menu className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="flex items-center space-x-1 text-zinc-400 hover:text-amber-400 transition text-xs sm:text-sm font-medium flex-shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Dashboard</span>
              </button>
              <span className="text-zinc-700">|</span>
              <div className="flex items-center space-x-1.5 sm:space-x-2 min-w-0">
                <Megaphone className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 flex-shrink-0" />
                <h1 className="text-sm sm:text-xl font-bold text-white truncate">Announcement Popup</h1>
                <span className={`text-[10px] sm:text-xs font-black px-1.5 sm:px-2 py-0.5 rounded-full flex-shrink-0 border ${
                  announcement.enabled
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    : 'bg-zinc-700/40 text-zinc-400 border-zinc-600'
                }`}>
                  {announcement.enabled ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
              <button
                type="button"
                onClick={handleToggle}
                className={`inline-flex items-center space-x-1 sm:space-x-1.5 px-3 sm:px-4 py-1.5 sm:py-2 font-bold rounded-xl text-xs sm:text-sm shadow transition border ${
                  announcement.enabled
                    ? 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20'
                    : 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white border-transparent'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{announcement.enabled ? 'Turn Off' : 'Turn On'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
        {/* Intro */}
        <div className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-red-500/10 border border-amber-500/30 rounded-2xl p-5 space-y-2">
          <div className="flex items-center space-x-2">
            <Megaphone className="w-5 h-5 text-orange-500" />
            <h2 className="text-white font-bold text-base">Site-wide Notice</h2>
          </div>
          <p className="text-zinc-400 text-xs sm:text-sm">
            Write an update your customers will see as a full-screen popup when they open the site — e.g. a
            <strong className="text-amber-400"> close date</strong> or holiday notice. While it is
            <strong className="text-white"> ON</strong>, the popup blocks the storefront so customers
            <strong className="text-red-400"> cannot place orders</strong> until you turn it off.
          </p>
        </div>

        {/* Status card */}
        <div className={`rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          announcement.enabled ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-zinc-900 border-zinc-800'
        }`}>
          <div className="flex items-center space-x-3">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
              announcement.enabled ? 'bg-emerald-500/20' : 'bg-zinc-800'
            }`}>
              <Megaphone className={`w-5 h-5 ${announcement.enabled ? 'text-emerald-400' : 'text-zinc-500'}`} />
            </div>
            <div>
              <p className="font-bold text-white text-sm">
                {announcement.enabled ? 'Popup is live' : 'Popup is off'}
              </p>
              <p className="text-xs text-zinc-400">
                {announcement.enabled
                  ? 'Customers will see this notice and cannot place orders until you turn it off.'
                  : 'Customers will not see any notice and can order normally.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggle}
            className={`relative inline-flex items-center h-9 w-16 rounded-full transition flex-shrink-0 ${
              announcement.enabled ? 'bg-emerald-500' : 'bg-zinc-700'
            }`}
            aria-pressed={announcement.enabled}
            aria-label="Toggle announcement popup"
          >
            <span className={`inline-block w-7 h-7 bg-white rounded-full shadow transform transition ${
              announcement.enabled ? 'translate-x-8' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* Editor + Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Form */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <h3 className="font-bold text-amber-400 text-sm uppercase tracking-wider">Edit Notice</h3>

            <div>
              <label className={labelCls}>Title</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className={inputCls}
                placeholder="e.g. Closed on Dec 25"
              />
            </div>

            <div>
              <label className={labelCls}>Message</label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={5}
                className={`${inputCls} resize-none`}
                placeholder="e.g. We will be closed on December 25 for Christmas. Ordering resumes on Dec 26 at 7 AM. Salamat!"
              />
            </div>

            <div>
              <label className={labelCls}>Style</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TONE_ORDER.map(key => {
                  const t = ANNOUNCEMENT_TONES[key];
                  const Icon = t.icon;
                  const active = tone === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTone(key)}
                      className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-xs font-bold transition ${
                        active
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-amber-400' : t.iconColor}`} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="flex items-center space-x-1.5 text-red-400 text-xs font-medium bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center space-x-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-xl shadow hover:from-amber-400 hover:to-red-400 transition text-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving…' : 'Save Notice'}</span>
              </button>
              {feedback && (
                <span className="inline-flex items-center space-x-1 text-emerald-400 text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  <span>{feedback}</span>
                </span>
              )}
            </div>
          </div>

          {/* Live preview */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-amber-400 text-sm uppercase tracking-wider">Live Preview</h3>
            <p className="text-[11px] text-zinc-500">This is how customers will see the popup.</p>

            <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 flex items-center justify-center min-h-[280px]">
              {hasContent ? (
                <div className={`w-full max-w-sm bg-zinc-900 border ${previewTone.card} rounded-3xl shadow-2xl overflow-hidden`}>
                  <div className="p-5 space-y-3">
                    <div className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${previewTone.badge}`}>
                      <PreviewIcon className="w-3 h-3" />
                      <span>{previewTone.label}</span>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center flex-shrink-0">
                        <PreviewIcon className={`w-5 h-5 ${previewTone.iconColor}`} />
                      </div>
                      {title.trim() && (
                        <h4 className="text-base font-extrabold text-white leading-tight pt-1">{title}</h4>
                      )}
                    </div>
                    {message.trim() && (
                      <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">{message}</p>
                    )}
                    <div className={`w-full inline-flex items-center justify-center space-x-1.5 py-2.5 rounded-2xl bg-gradient-to-r ${previewTone.button} text-white font-bold text-sm`}>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Ordering is temporarily paused</span>
                    </div>
                    <p className="text-center text-[10px] text-zinc-400 font-medium">Please check back again soon. Salamat!</p>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-2 text-zinc-500">
                  <X className="w-8 h-8 mx-auto opacity-40" />
                  <p className="text-xs">Add a title or message to see the preview.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnnouncementManager;
