import React, { useState } from 'react';
import {
  ArrowLeft, Plus, Edit, Trash2, Save, X, Truck, Menu,
  User, KeyRound, Eye, EyeOff, ShieldCheck, Copy, Check
} from 'lucide-react';
import { MAX_RIDERS, useRiders } from '../hooks/useRiders';
import { Rider } from '../types';

interface RiderManagerProps {
  onBack: () => void;
  onOpenSlideMenu?: () => void;
}

const inputCls =
  'w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent transition';
const labelCls = 'block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5';

const RiderManager: React.FC<RiderManagerProps> = ({ onBack, onOpenSlideMenu }) => {
  const { riders, addRider, updateRider, deleteRider } = useRiders();

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedLink, setCopiedLink] = useState(false);

  const isFull = riders.length >= MAX_RIDERS;

  const resetForm = () => {
    setIsEditing(false);
    setEditingId(null);
    setName('');
    setPassword('');
    setFormError('');
  };

  const handleStartAdd = () => {
    if (isFull) return;
    setEditingId(null);
    setName('');
    setPassword('');
    setFormError('');
    setIsEditing(true);
  };

  const handleStartEdit = (rider: Rider) => {
    setEditingId(rider.id);
    setName(rider.name);
    setPassword(rider.password);
    setFormError('');
    setIsEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Pakilagay ang pangalan ng rider.');
      return;
    }
    if (!password.trim()) {
      setFormError('Pakilagay ang password ng rider.');
      return;
    }

    const duplicate = riders.some(
      r => r.id !== editingId && r.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (duplicate) {
      setFormError('May rider account na ganito ang pangalan.');
      return;
    }

    if (editingId) {
      updateRider(editingId, { name, password });
    } else {
      if (isFull) {
        setFormError(`Maximum of ${MAX_RIDERS} rider accounts lang ang pwede.`);
        return;
      }
      addRider(name, password);
    }
    resetForm();
  };

  const handleDelete = (rider: Rider) => {
    if (confirm(`Burahin ang rider account ni ${rider.name}?`)) {
      deleteRider(rider.id);
      if (editingId === rider.id) resetForm();
    }
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}/delivery`;
    navigator.clipboard.writeText(link).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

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
                <Truck className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 flex-shrink-0" />
                <h1 className="text-sm sm:text-xl font-bold text-white truncate">Delivery Riders</h1>
                <span className="text-[10px] sm:text-xs font-black bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 sm:px-2 py-0.5 rounded-full flex-shrink-0">
                  {riders.length}/{MAX_RIDERS}
                </span>
              </div>
            </div>

            <div className="flex items-center space-x-2 flex-shrink-0">
              <button
                type="button"
                onClick={handleStartAdd}
                disabled={isFull}
                className="inline-flex items-center space-x-1 sm:space-x-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-xl text-xs sm:text-sm shadow transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                <span>Add Rider</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
        {/* Intro Banner */}
        <div className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-red-500/10 border border-amber-500/30 rounded-2xl p-5 space-y-3">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-orange-500" />
            <h2 className="text-white font-bold text-base">Delivery Rider Accounts</h2>
          </div>
          <p className="text-zinc-400 text-xs sm:text-sm">
            Gumawa ng rider accounts dito (maximum <strong className="text-amber-400">{MAX_RIDERS} accounts</strong> lang).
            Gagamitin ito ng rider para makapag-login sa Rider Portal at makita ang mga confirmed / ready-to-prepare na delivery orders.
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Rider Portal Link:</span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs font-mono text-amber-400 hover:border-amber-500/50 transition self-start"
              title="Copy rider portal link"
            >
              <span>/delivery</span>
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Add / Edit Form */}
        {isEditing && (
          <div className="bg-zinc-900 border border-amber-500/40 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white text-sm flex items-center space-x-2">
                <User className="w-4 h-4 text-amber-400" />
                <span>{editingId ? 'I-edit ang Rider Account' : 'Bagong Rider Account'}</span>
              </h3>
              <button
                type="button"
                onClick={resetForm}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                aria-label="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Rider Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className={inputCls}
                    placeholder="e.g. Juan Dela Cruz"
                    autoFocus
                  />
                </div>
                <div>
                  <label className={labelCls}>Password</label>
                  <input
                    type="text"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className={inputCls}
                    placeholder="e.g. rider123"
                  />
                </div>
              </div>

              {formError && (
                <div className="flex items-center space-x-1.5 text-red-400 text-xs font-medium bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  <span>⚠️</span><span>{formError}</span>
                </div>
              )}

              <div className="flex items-center space-x-2">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-xl shadow hover:from-amber-400 hover:to-red-400 transition text-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingId ? 'Save Changes' : 'Create Account'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 rounded-xl transition text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Existing Riders */}
        {riders.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-12 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center mx-auto text-3xl">
              🛵
            </div>
            <h3 className="text-lg font-bold text-white">Wala pang rider account</h3>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Pindutin ang "Add Rider" para gumawa ng account para sa iyong delivery rider.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {riders.map(rider => {
              const showPw = visiblePasswords[rider.id];
              return (
                <div
                  key={rider.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-red-600 flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-white text-base truncate">{rider.name}</h3>
                      <div className="flex items-center space-x-1.5 text-xs text-zinc-400">
                        <KeyRound className="w-3.5 h-3.5" />
                        <span className="font-mono text-amber-400">
                          {showPw ? rider.password : '•'.repeat(Math.max(6, rider.password.length))}
                        </span>
                        <button
                          type="button"
                          onClick={() => setVisiblePasswords(prev => ({ ...prev, [rider.id]: !prev[rider.id] }))}
                          className="text-zinc-500 hover:text-white transition"
                          title={showPw ? 'Hide password' : 'Show password'}
                        >
                          {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 self-end sm:self-center flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(rider)}
                      className="px-3 py-2 rounded-xl text-xs font-bold border bg-zinc-800 text-zinc-300 hover:text-amber-400 border-zinc-700 hover:border-amber-500/40 transition flex items-center space-x-1.5"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rider)}
                      className="px-3 py-2 rounded-xl text-xs font-bold border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition flex items-center space-x-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isFull && !isEditing && (
          <p className="text-center text-xs text-zinc-500">
            Naabot na ang maximum na {MAX_RIDERS} rider accounts. Mag-delete muna ng existing account para makagawa ng bago.
          </p>
        )}
      </div>
    </div>
  );
};

export default RiderManager;
