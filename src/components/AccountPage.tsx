import React, { useState } from 'react';
import { Heart, LogOut, Package, Shield, Search } from 'lucide-react';
import { AppRoute, Order, Product, UserProfile } from '../types';
import { formatEtb, formatShortDate } from '../lib/format';

interface AccountPageProps {
  user: UserProfile | null;
  products: Product[];
  wishlistIds: string[];
  orders: Order[];
  onGoogleSignIn: () => Promise<void>;
  onJwtLogin: (email: string, password: string) => Promise<void>;
  onJwtRegister: (name: string, email: string, password: string, phone: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (route: AppRoute) => void;
}

export const AccountPage: React.FC<AccountPageProps> = ({
  user,
  products,
  wishlistIds,
  orders,
  onGoogleSignIn,
  onJwtLogin,
  onJwtRegister,
  onSignOut,
  onSelectProduct,
  onToggleWishlist,
  onQuickAdd,
  onNavigate,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('+251 9');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [trackNumber, setTrackNumber] = useState('');
  const [trackEmail, setTrackEmail] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await onJwtLogin(email.trim(), password);
      } else {
        await onJwtRegister(name.trim(), email.trim(), password, phone.trim());
      }
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackedOrder(null);
    setTrackingBusy(true);
    try {
      const localMatch = orders.find(
        (o) =>
          o.orderNumber.toUpperCase() === trackNumber.trim().toUpperCase() &&
          o.customerEmail.toLowerCase() === trackEmail.trim().toLowerCase()
      );
      if (localMatch) {
        setTrackedOrder(localMatch);
        return;
      }

      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(trackNumber.trim())}&email=${encodeURIComponent(trackEmail.trim())}`
      );
      const data = (await res.json()) as Order & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Order not found.');
      }
      setTrackedOrder(data);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setTrackingBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <div className="border-b border-black/8 pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
            Client Portal
          </p>
          <h1 className="font-serif text-4xl font-semibold text-[#0A0A0A] mt-1">
            Account, Wishlist & Order Tracking
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="inline-flex items-center gap-2 px-4 py-2.5 border border-black/20 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Shield className="w-3.5 h-3.5 text-[#B8860B]" />
          <span>Admin Dashboard</span>
        </button>
      </div>

      {/* Sign In / Profile Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-black/8 p-7 space-y-6">
          {user ? (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-[#B8860B] font-semibold">
                  Signed In · {user.role === 'admin' ? 'Atelier Admin' : 'Member'}
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A] mt-1">
                  {user.displayName}
                </h2>
                <p className="text-sm text-neutral-600">{user.email}</p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
                  >
                    Open Admin Console
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="px-4 py-2.5 border border-black/15 text-xs font-medium inline-flex items-center gap-2 hover:border-[#0A0A0A] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2">
                <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                  Sign In or Create Account
                </h2>
                <p className="text-xs text-neutral-600">
                  Sync your saved wishlist and order history across devices.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="w-full py-3 px-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-black/10" />
                <span className="shrink mx-3 text-xs text-neutral-400">or with email</span>
                <div className="flex-grow border-t border-black/10" />
              </div>

              <div className="flex border border-black/10 bg-[#FAF9F6] p-1">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2 text-xs font-medium cursor-pointer ${
                    authMode === 'login' ? 'bg-white text-[#0A0A0A] shadow-xs' : 'text-neutral-500'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`flex-1 py-2 text-xs font-medium cursor-pointer ${
                    authMode === 'register' ? 'bg-white text-[#0A0A0A] shadow-xs' : 'text-neutral-500'
                  }`}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'register' && (
                  <>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                    />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ethiopian Phone (+251...)"
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                    />
                  </>
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 8 characters)"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />

                {authError && <p className="text-xs text-red-700">{authError}</p>}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 border border-[#0A0A0A] text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {authBusy
                    ? 'Please wait...'
                    : authMode === 'login'
                      ? 'Sign In with Email'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Order Tracker */}
        <div className="lg:col-span-7 bg-white border border-black/8 p-7 space-y-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#B8860B] font-semibold">
              <Package className="w-3.5 h-3.5" />
              <span>Atelier Order Tracking</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
              Track Your Shipment
            </h2>
          </div>

          <form onSubmit={handleTrackLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              required
              value={trackNumber}
              onChange={(e) => setTrackNumber(e.target.value)}
              placeholder="Order # (e.g. EFFA-261042)"
              className="sm:col-span-5 px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm font-mono uppercase focus:outline-none focus:border-[#B8860B]"
            />
            <input
              type="email"
              required
              value={trackEmail}
              onChange={(e) => setTrackEmail(e.target.value)}
              placeholder="Checkout email"
              className="sm:col-span-5 px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />
            <button
              type="submit"
              disabled={trackingBusy}
              className="sm:col-span-2 px-4 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#B8860B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Track</span>
            </button>
          </form>

          {trackError && <p className="text-xs text-red-700">{trackError}</p>}

          {trackedOrder && (
            <div className="p-5 bg-[#FAF9F6] border border-black/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 pb-3">
                <span className="font-mono text-sm font-semibold text-[#0A0A0A]">
                  #{trackedOrder.orderNumber}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#B8860B]">
                  {trackedOrder.orderStatus} · {trackedOrder.paymentStatus.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                {(['processing', 'tailoring', 'shipped', 'delivered'] as const).map((step, idx) => {
                  const stages = ['processing', 'tailoring', 'shipped', 'delivered'];
                  const currentIdx = stages.indexOf(trackedOrder.orderStatus);
                  const completed = currentIdx >= idx;
                  return (
                    <div key={step} className="space-y-1.5">
                      <div className={`h-1.5 w-full ${completed ? 'bg-[#B8860B]' : 'bg-black/10'}`} />
                      <span className={`capitalize block ${completed ? 'font-semibold text-[#0A0A0A]' : 'text-neutral-400'}`}>
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-neutral-600">
                {trackedOrder.trackingNote || 'Preparing at Effa Fashion Bole Atelier.'}
              </p>
            </div>
          )}

          {/* Signed-in / Session Orders */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs uppercase tracking-[0.14em] text-neutral-500 font-semibold">
              Your Recent Orders ({orders.length})
            </h3>
            {orders.length === 0 ? (
              <p className="text-sm text-neutral-500">
                Orders placed during this session or under your signed-in account appear here.
              </p>
            ) : (
              <div className="divide-y divide-black/8 border border-black/8">
                {orders.map((ord) => (
                  <div key={ord.orderNumber} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-mono font-semibold text-[#0A0A0A]">#{ord.orderNumber}</p>
                      <p className="text-xs text-neutral-500">
                        {formatShortDate(ord.createdAt)} · {ord.paymentMethod.toUpperCase()} · {ord.orderStatus}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">{formatEtb(ord.totalEtb)}</p>
                      <p className="text-xs text-[#B8860B] capitalize">{ord.paymentStatus.replace('_', ' ')}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Wishlist Section */}
      <section className="space-y-6">
        <div className="flex items-center gap-2 border-b border-black/8 pb-4">
          <Heart className="w-4 h-4 text-[#B8860B]" />
          <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
            Saved Wishlist ({wishlistProducts.length})
          </h2>
        </div>

        {wishlistProducts.length === 0 ? (
          <div className="bg-white border border-black/8 p-10 text-center space-y-3">
            <p className="text-sm text-neutral-600">
              You have not saved any pieces yet. Tap the heart icon on any item to curate your private wardrobe.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
            >
              Browse Shop
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {wishlistProducts.map((product) => (
              <div key={product.id} className="bg-white border border-black/8 p-4 flex gap-4 items-center">
                <img
                  src={product.images[0]}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onClick={() => onSelectProduct(product)}
                  className="w-20 h-24 object-cover bg-[#F3F1EC] cursor-pointer shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="font-serif text-lg font-semibold text-[#0A0A0A] truncate block hover:text-[#B8860B] cursor-pointer"
                  >
                    {product.name}
                  </button>
                  <p className="text-sm font-semibold tabular-nums">{formatEtb(product.priceEtb)}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onQuickAdd(product)}
                      className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-medium cursor-pointer"
                    >
                      Add to Bag
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      className="px-2.5 py-1.5 border border-black/15 text-xs text-neutral-600 hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
