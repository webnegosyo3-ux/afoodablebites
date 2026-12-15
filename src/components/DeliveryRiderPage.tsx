import React, { useMemo, useState } from 'react';
import {
  Truck, Phone, MapPin, Clock, Lock, LogOut, RefreshCw,
  CheckCircle2, ShoppingBag, User, Flame, MessageSquare, Copy, Check
} from 'lucide-react';
import { useOrders } from '../hooks/useOrders';
import { useRiders } from '../hooks/useRiders';
import { AdminOrder } from '../types';
import { getOrderDeliveryFee } from '../utils/delivery';

const RIDER_AUTH_KEY = 'afoodable_rider_auth';
const RIDER_NAME_KEY = 'afoodable_rider_name';

const inputCls =
  'w-full px-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent transition';
const labelCls = 'block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-1.5';

type FilterKey = 'available' | 'mine' | 'all';

const DeliveryRiderPage: React.FC = () => {
  const { orders, assignOrderToRider, refetch } = useOrders();
  const { riders } = useRiders();

  const [isAuthenticated, setIsAuthenticated] = useState(
    () => localStorage.getItem(RIDER_AUTH_KEY) === 'true'
  );
  const [riderName, setRiderName] = useState(
    () => localStorage.getItem(RIDER_NAME_KEY) || ''
  );
  const [nameInput, setNameInput] = useState(riderName);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [filter, setFilter] = useState<FilterKey>('available');
  const [justAssigned, setJustAssigned] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Only confirmed, ready-to-prepare delivery orders are shown to riders.
  const deliveryOrders = useMemo(
    () => orders.filter(o => o.serviceType === 'delivery' && o.status === 'preparing'),
    [orders]
  );

  const counts = {
    available: deliveryOrders.filter(o => !o.riderName).length,
    mine: deliveryOrders.filter(o => o.riderName === riderName).length,
    all: deliveryOrders.length,
  };

  const visibleOrders = deliveryOrders.filter(o => {
    if (filter === 'available') return !o.riderName;
    if (filter === 'mine') return o.riderName === riderName;
    return true;
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!cleanName) {
      setLoginError('Please enter your rider name.');
      return;
    }

    const account = riders.find(
      r => r.name.trim().toLowerCase() === cleanName.toLowerCase() && r.password === password
    );

    if (!account) {
      setLoginError('Mali ang pangalan o password. Subukan ulit.');
      return;
    }

    setRiderName(account.name);
    localStorage.setItem(RIDER_NAME_KEY, account.name);
    localStorage.setItem(RIDER_AUTH_KEY, 'true');
    setIsAuthenticated(true);
    setLoginError('');
    setPassword('');
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem(RIDER_AUTH_KEY);
    setPassword('');
    setNameInput(riderName);
  };

  const handleAssign = (order: AdminOrder) => {
    assignOrderToRider(order.id, riderName);
    setJustAssigned(order.id);
    setTimeout(() => setJustAssigned(null), 2500);
  };

  const handleCopy = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-PH', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return iso;
    }
  };

  // ── LOGIN SCREEN ─────────────────────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-zinc-950 relative flex items-center justify-center p-4 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/8 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-orange-600/8 rounded-full blur-[120px] pointer-events-none" />

        <div className="w-full max-w-sm relative z-10">
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-5">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 blur-xl opacity-40 scale-110" />
              <div className="relative w-32 h-32 rounded-full ring-4 ring-amber-500/50 shadow-2xl overflow-hidden">
                <img
                  src="/images/afodable-bites-logo.jpg"
                  alt="Afoodable Bites"
                  className="w-full h-full object-cover"
                  onError={e => { e.currentTarget.src = '/logo.jpg'; }}
                />
              </div>
              <div className="absolute -bottom-1 -right-1 bg-gradient-to-br from-amber-500 via-orange-500 to-red-600 rounded-full p-2 shadow-lg ring-2 ring-zinc-950">
                <Truck className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="text-center space-y-1">
              <h1 className="text-3xl font-black tracking-tight flex items-center justify-center space-x-2">
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-300">
                  Afoodable
                </span>
                <span className="text-white">Bites</span>
                <Flame className="w-6 h-6 text-orange-500 animate-pulse flex-shrink-0" />
              </h1>
              <div className="flex items-center justify-center space-x-2 pt-1">
                <div className="h-px w-10 bg-gradient-to-r from-transparent to-amber-500/50" />
                <span className="text-zinc-500 text-xs font-semibold uppercase tracking-widest">Rider Portal</span>
                <div className="h-px w-10 bg-gradient-to-l from-transparent to-amber-500/50" />
              </div>
            </div>
          </div>

          <div className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-3xl p-7 shadow-2xl">
            <div className="h-1 bg-gradient-to-r from-amber-400 via-orange-500 to-red-500 rounded-full mb-6 -mx-7 mt-[-28px] rounded-t-3xl" />

            <h2 className="text-white font-bold text-base mb-5 text-center flex items-center justify-center space-x-2">
              <span>🛵</span><span>Rider Login</span>
            </h2>
            {riders.length === 0 && (
              <div className="mb-4 flex items-start space-x-1.5 text-amber-300 text-xs font-medium bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                <span>ℹ️</span>
                <span>Wala pang rider account. Ipagawa muna sa owner sa Admin Dashboard → Delivery Riders.</span>
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className={labelCls}>Rider Name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  className={inputCls}
                  placeholder="Enter your name"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className={labelCls}>Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={inputCls}
                  placeholder="Enter rider password"
                  required
                />
                {loginError && (
                  <div className="mt-2 flex items-center space-x-1.5 text-red-400 text-xs font-medium bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    <span>⚠️</span><span>{loginError}</span>
                  </div>
                )}
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center space-x-2 px-5 py-3 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-xl shadow hover:from-amber-400 hover:to-red-400 transition-all text-sm"
              >
                <Lock className="w-4 h-4" /><span>Log In</span>
              </button>
            </form>

            <p className="text-zinc-600 text-[11px] text-center mt-5">
              🔒 Restricted access · Afoodable Bites Delivery Riders Only
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── RIDER DASHBOARD ──────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-16">
      {/* Top Navbar */}
      <div className="bg-zinc-900 border-b border-zinc-800 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-3 sm:px-6">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
            <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-red-600 flex items-center justify-center flex-shrink-0">
                <Truck className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-bold text-white truncate">Delivery Orders</h1>
                <p className="text-[11px] text-zinc-400 truncate flex items-center space-x-1">
                  <User className="w-3 h-3" />
                  <span>Rider: <span className="text-amber-400 font-semibold">{riderName}</span></span>
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1.5 sm:space-x-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => refetch()}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 transition active:scale-95"
                title="Refresh orders"
                aria-label="Refresh orders"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold border border-zinc-700 text-zinc-300 hover:text-red-400 hover:border-red-500/40 transition flex items-center space-x-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-4 sm:space-y-6">
        {/* Filter Tabs */}
        <div className="grid grid-cols-3 gap-2">
          {([
            { key: 'available', label: 'Available' },
            { key: 'mine', label: 'My Deliveries' },
            { key: 'all', label: 'All' },
          ] as const).map(tab => {
            const isActive = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 border ${
                  isActive
                    ? 'bg-amber-500 text-black border-amber-400 shadow-md'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white border-zinc-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                    isActive ? 'bg-black/20 text-black' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Orders */}
        {visibleOrders.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-12 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center mx-auto text-3xl">
              🛵
            </div>
            <h3 className="text-lg font-bold text-white">No delivery orders</h3>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              {filter === 'mine'
                ? 'You have not claimed any delivery order yet.'
                : 'Confirmed delivery orders ready for preparation will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleOrders.map(order => {
              const isMine = order.riderName === riderName;
              const isTaken = !!order.riderName && !isMine;

              return (
                <div
                  key={order.id}
                  className={`bg-zinc-900 border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 ${
                    isMine ? 'border-emerald-500/50' : isTaken ? 'border-zinc-800 opacity-80' : 'border-amber-500/50 ring-1 ring-amber-500/20'
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-800">
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 font-black text-sm flex-shrink-0">
                        #{order.id.replace('AB-', '')}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-white text-base leading-tight truncate">
                          {order.customerName}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-0.5 flex items-center space-x-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatTimestamp(order.createdAt)}</span>
                        </p>
                      </div>
                    </div>
                    {isMine ? (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-emerald-500/15 text-emerald-400 border-emerald-500/40 flex items-center space-x-1 flex-shrink-0">
                        <CheckCircle2 className="w-3 h-3" /><span>Assigned to You</span>
                      </span>
                    ) : isTaken ? (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-zinc-800 text-zinc-400 border-zinc-700 flex-shrink-0">
                        {order.riderName}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-amber-500/15 text-amber-400 border-amber-500/40 flex items-center space-x-1 flex-shrink-0">
                        <Flame className="w-3 h-3" /><span>Ready</span>
                      </span>
                    )}
                  </div>

                  {/* Customer Info */}
                  <div className="space-y-3 bg-zinc-950/60 rounded-xl p-3.5 border border-zinc-800/80 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={`tel:${order.contactNumber}`}
                        className="flex items-center space-x-2 text-amber-400 font-bold hover:underline min-w-0"
                      >
                        <Phone className="w-4 h-4 flex-shrink-0" />
                        <span className="truncate">{order.contactNumber}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopy(order.contactNumber, `${order.id}-phone`)}
                        className="flex-shrink-0 inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-amber-400 hover:border-amber-500/40 transition"
                        title="Copy phone number"
                      >
                        {copiedField === `${order.id}-phone` ? (
                          <><Check className="w-3.5 h-3.5 text-emerald-400" /><span className="text-emerald-400">Copied</span></>
                        ) : (
                          <><Copy className="w-3.5 h-3.5" /><span>Copy</span></>
                        )}
                      </button>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start space-x-2 text-zinc-200 min-w-0">
                        <MapPin className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                        <span>
                          {order.address || 'No address provided'}
                          {order.landmark && <span className="text-zinc-400"> (Landmark: {order.landmark})</span>}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            order.landmark ? `${order.address} (Landmark: ${order.landmark})` : order.address || '',
                            `${order.id}-address`
                          )
                        }
                        className="flex-shrink-0 inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-amber-400 hover:border-amber-500/40 transition"
                        title="Copy location"
                      >
                        {copiedField === `${order.id}-address` ? (
                          <><Check className="w-3.5 h-3.5 text-emerald-400" /><span className="text-emerald-400">Copied</span></>
                        ) : (
                          <><Copy className="w-3.5 h-3.5" /><span>Copy</span></>
                        )}
                      </button>
                    </div>
                    {order.notes && (
                      <div className="flex items-start space-x-2 text-amber-200/90 italic">
                        <MessageSquare className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>"{order.notes}"</span>
                      </div>
                    )}
                  </div>

                  {/* Items Summary */}
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center space-x-1.5">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>{order.items.reduce((acc, i) => acc + i.quantity, 0)} item(s)</span>
                    </span>
                    <div className="divide-y divide-zinc-800/60 bg-zinc-950/40 rounded-xl px-4 border border-zinc-800/60">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between text-xs">
                          <span className="text-zinc-300">
                            <span className="font-bold text-white">{item.quantity}x</span> {item.name}
                          </span>
                          <span className="font-bold text-amber-400">₱{item.totalPrice * item.quantity}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Total + Assign */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <span className="text-[11px] text-zinc-500 block">Order Total</span>
                      <span className="text-lg font-black text-amber-400">₱{order.total}</span>
                      <span className="text-[11px] text-zinc-400 block">
                        Delivery fee: ₱{getOrderDeliveryFee(order)}
                      </span>
                    </div>

                    {isMine ? (
                      <div className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 font-bold text-sm">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Assigned</span>
                      </div>
                    ) : isTaken ? (
                      <div className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-zinc-800 text-zinc-400 border border-zinc-700 font-bold text-sm">
                        <User className="w-4 h-4" />
                        <span>{order.riderName}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAssign(order)}
                        className={`inline-flex items-center justify-center space-x-2 px-6 py-2.5 rounded-xl font-bold text-sm shadow transition-all active:scale-95 ${
                          justAssigned === order.id
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white hover:from-amber-400 hover:to-red-400'
                        }`}
                      >
                        {justAssigned === order.id ? (
                          <><CheckCircle2 className="w-4 h-4" /><span>Assigned!</span></>
                        ) : (
                          <><Truck className="w-4 h-4" /><span>Assign to Me</span></>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DeliveryRiderPage;
