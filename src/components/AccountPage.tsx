import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AppRoute, Order, Product, UserNotification, UserProfile } from '../types';
import { CONTACT_INFO } from '../data/catalog';
import { auth } from '../lib/firebase';
import { formatEtb, formatShortDate } from '../lib/format';
import { safeFetchJson } from '../lib/api';

interface AccountPageProps {
  user: UserProfile | null;
  jwtToken: string | null;
  products: Product[];
  wishlistIds: string[];
  orders: Order[];
  cartCount: number;
  initialAuthMode?: 'login' | 'register';
  onGoogleSignIn: () => Promise<void>;
  onJwtLogin: (email: string, password: string) => Promise<void>;
  onJwtRegister: (name: string, email: string, password: string, phone: string) => Promise<void>;
  onUpdateProfile: (updates: {
    displayName: string;
    phone: string;
    city: string;
    subCity: string;
    address: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotifyUser?: (msg: string) => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (route: AppRoute) => void;
}

type AccountSection =
  | 'overview'
  | 'notifications'
  | 'orders'
  | 'track'
  | 'wishlist'
  | 'profile';

export const AccountPage: React.FC<AccountPageProps> = ({
  user,
  jwtToken,
  products,
  wishlistIds,
  orders,
  cartCount,
  initialAuthMode = 'register',
  onGoogleSignIn,
  onJwtLogin,
  onJwtRegister,
  onUpdateProfile,
  onSignOut,
  onNotifyUser,
  onSelectProduct,
  onToggleWishlist,
  onQuickAdd,
  onNavigate,
}) => {
  const [activeSection, setActiveSection] = useState<AccountSection>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialAuthMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [duplicateDetected, setDuplicateDetected] = useState(false);
  const [authSuccess, setAuthSuccess] = useState('');

  const [serverNotifications, setServerNotifications] = useState<UserNotification[]>([]);
  const [serverOrders, setServerOrders] = useState<Order[]>([]);
  const [localReadIds, setLocalReadIds] = useState<Set<string>>(new Set());
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'orders'>('all');
  const [syncing, setSyncing] = useState(false);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const [trackNumber, setTrackNumber] = useState('');
  const [trackEmail, setTrackEmail] = useState(user?.email || '');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackError, setTrackError] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);

  const [profileName, setProfileName] = useState(user?.displayName || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileCity, setProfileCity] = useState(user?.city || 'Burayu Dire');
  const [profileSubCity, setProfileSubCity] = useState(user?.subCity || '');
  const [profileAddress, setProfileAddress] = useState(user?.address || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  useEffect(() => {
    if (user?.email && !trackEmail) {
      setTrackEmail(user.email);
    }
  }, [user?.email, trackEmail]);

  useEffect(() => {
    if (user) {
      setProfileName(user.displayName || '');
      setProfilePhone(user.phone || '');
      setProfileCity(user.city || '');
      setProfileSubCity(user.subCity || '');
      setProfileAddress(user.address || '');
    } else {
      setProfileMsg('');
      setProfileErr('');
    }
  }, [user]);

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    if (jwtToken) return jwtToken;
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [jwtToken]);

  const fetchAccountData = useCallback(
    async (silent = false) => {
      if (!user) return;
      const token = await getBearerToken();
      if (!token) return;
      if (!silent) setSyncing(true);
      try {
        const res = await safeFetchJson<{
          notifications?: UserNotification[];
          unreadCount?: number;
          orders?: Order[];
        }>('/api/account/notifications', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && res.data && !res.isHtmlFallback) {
          const nextNotifs = res.data.notifications || [];
          setServerNotifications(nextNotifs);
          if (Array.isArray(res.data.orders)) {
            setServerOrders(res.data.orders);
          }

          if (seenNotifIdsRef.current === null) {
            seenNotifIdsRef.current = new Set(nextNotifs.map((n) => n.id));
          } else {
            const freshUnread = nextNotifs.filter(
              (n) => !n.read && !seenNotifIdsRef.current!.has(n.id)
            );
            nextNotifs.forEach((n) => seenNotifIdsRef.current!.add(n.id));
            if (freshUnread.length > 0 && onNotifyUser) {
              onNotifyUser(`${freshUnread[0].title}: ${freshUnread[0].message}`);
            }
          }
        }
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [user, getBearerToken, onNotifyUser]
  );

  useEffect(() => {
    if (!user) {
      setServerNotifications([]);
      setServerOrders([]);
      seenNotifIdsRef.current = null;
      setActiveSection('overview');
      setMobileSidebarOpen(false);
      return;
    }
    void fetchAccountData(false);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAccountData(true);
      }
    }, 8000);
    return () => window.clearInterval(intervalId);
  }, [user, fetchAccountData]);

  const mergedOrders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of orders) {
      if (o?.orderNumber) map.set(o.orderNumber.toUpperCase(), o);
    }
    for (const o of serverOrders) {
      if (o?.orderNumber) {
        const key = o.orderNumber.toUpperCase();
        const existing = map.get(key);
        if (!existing || (o.updatedAt || '') >= (existing.updatedAt || '')) {
          map.set(key, o);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [orders, serverOrders]);

  const combinedNotifications = useMemo(() => {
    const list: UserNotification[] = [...serverNotifications];
    const coveredOrderNumbers = new Set(
      list.filter((n) => n.orderNumber).map((n) => n.orderNumber!.toUpperCase())
    );

    for (const ord of mergedOrders) {
      const key = ord.orderNumber.toUpperCase();
      if (!coveredOrderNumbers.has(key)) {
        list.push({
          id: `local_ord_${key}`,
          recipientEmail: ord.customerEmail,
          type: 'order_placed',
          title: `Order Confirmed #${ord.orderNumber}`,
          message: `Status: ${ord.orderStatus.toUpperCase()} · Total ${formatEtb(ord.totalEtb)}. ${ord.trackingNote || 'Preparing at Ifa Fashion Burayu Dire.'}`,
          orderNumber: ord.orderNumber,
          read: localReadIds.has(`local_ord_${key}`),
          createdAt: ord.createdAt,
        });
      }
    }

    if (list.length === 0) {
      list.push({
        id: 'local_welcome_promo',
        recipientEmail: user?.email || 'guest',
        type: 'promo',
        title: user ? `Welcome, ${user.displayName}` : 'Member Offer · Code EFFA15',
        message:
          'Save 15% on orders over 5,000 ETB with code EFFA15, or 10% off with ADDIS10. Need sizing advice? Call 0910624704.',
        read: localReadIds.has('local_welcome_promo'),
        createdAt: new Date().toISOString(),
      });
    }

    return list
      .map((n) => (localReadIds.has(n.id) ? { ...n, read: true } : n))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [serverNotifications, mergedOrders, localReadIds, user]);

  const unreadCount = useMemo(
    () => combinedNotifications.filter((n) => !n.read).length,
    [combinedNotifications]
  );

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'unread') return combinedNotifications.filter((n) => !n.read);
    if (notifFilter === 'orders') {
      return combinedNotifications.filter(
        (n) => n.type === 'order_placed' || n.type === 'order_update'
      );
    }
    return combinedNotifications;
  }, [combinedNotifications, notifFilter]);

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const handleMarkNotificationRead = async (id: string) => {
    setLocalReadIds((prev) => new Set(prev).add(id));
    setServerNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const token = await getBearerToken();
    if (!token || id.startsWith('local_')) return;
    await safeFetchJson(`/api/account/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  const handleMarkAllRead = async () => {
    setLocalReadIds((prev) => {
      const next = new Set(prev);
      combinedNotifications.forEach((n) => next.add(n.id));
      return next;
    });
    setServerNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const token = await getBearerToken();
    if (!token) return;
    await safeFetchJson('/api/account/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileMsg('');
    setProfileErr('');

    if (profileName.trim().length < 2) {
      setProfileErr('Full name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      await onUpdateProfile({
        displayName: profileName.trim(),
        phone: profilePhone.trim(),
        city: profileCity.trim(),
        subCity: profileSubCity.trim(),
        address: profileAddress.trim(),
      });
      setProfileMsg('Your profile information has been saved to the database.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError('');
    setDuplicateDetected(false);
    setAuthSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (authMode === 'register' && cleanName.length < 2) {
      setAuthError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (authMode === 'register' && phoneDigits.length < 9) {
      setAuthError('Please enter a valid Ethiopian phone number (e.g. 0910624704).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await onJwtLogin(cleanEmail, password);
        setAuthSuccess('Welcome back! You are signed in to your Ifa Fashion account.');
      } else {
        await onJwtRegister(cleanName, cleanEmail, password, cleanPhone);
        setAuthSuccess('Welcome to Ifa Fashion! Your account is ready.');
      }
      setPassword('');
      setActiveSection('overview');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to complete authentication.';
      setAuthError(message);
      if (/already registered|already exists|sign in instead/i.test(message)) {
        setDuplicateDetected(true);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogle = async () => {
    setAuthError('');
    setAuthSuccess('');
    setAuthBusy(true);
    try {
      await onGoogleSignIn();
      setActiveSection('overview');
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was closed or blocked by your browser. You can register or sign in with your email below.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const lookupOrder = useCallback(
    async (orderNumInput: string, emailInput: string) => {
      setTrackError('');
      setTrackedOrder(null);
      setTrackingBusy(true);
      try {
        const localMatch = mergedOrders.find(
          (o) =>
            o.orderNumber.toUpperCase() === orderNumInput.trim().toUpperCase() &&
            o.customerEmail.toLowerCase() === emailInput.trim().toLowerCase()
        );
        if (localMatch) {
          setTrackedOrder(localMatch);
          return;
        }

        const res = await safeFetchJson<Order & { error?: string }>(
          `/api/orders/track?orderNumber=${encodeURIComponent(orderNumInput.trim())}&email=${encodeURIComponent(emailInput.trim())}`
        );
        if (res.isHtmlFallback) {
          throw new Error(
            'No matching order found in this session. Please check your order number and email, or call 0910624704.'
          );
        }
        if (!res.ok || !res.data) {
          throw new Error(
            res.error || 'No matching order found. Please double-check your order number and email.'
          );
        }
        setTrackedOrder(res.data);
      } catch (err) {
        setTrackError(err instanceof Error ? err.message : 'Unable to locate order.');
      } finally {
        setTrackingBusy(false);
      }
    },
    [mergedOrders]
  );

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupOrder(trackNumber, trackEmail);
  };

  const openOrderTrackerFor = (orderNum: string, orderEmail?: string) => {
    const emailToUse = orderEmail || user?.email || trackEmail;
    setTrackNumber(orderNum);
    if (emailToUse) setTrackEmail(emailToUse);
    setActiveSection('track');
    setMobileSidebarOpen(false);
    if (orderNum && emailToUse) {
      void lookupOrder(orderNum, emailToUse);
    }
  };

  const sidebarItems: Array<{
    group: string;
    items: Array<{
      id: AccountSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      count?: number;
      highlightUnread?: boolean;
    }>;
  }> = [
    {
      group: 'My Dashboard',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          icon: LayoutDashboard,
        },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          count: unreadCount > 0 ? unreadCount : undefined,
          highlightUnread: unreadCount > 0,
        },
        {
          id: 'orders',
          label: 'My Orders',
          icon: Package,
          count: mergedOrders.length > 0 ? mergedOrders.length : undefined,
        },
      ],
    },
    {
      group: 'Shopping & Care',
      items: [
        {
          id: 'track',
          label: 'Track Shipment',
          icon: Truck,
        },
        {
          id: 'wishlist',
          label: 'Saved Wishlist',
          icon: Heart,
          count: wishlistProducts.length > 0 ? wishlistProducts.length : undefined,
        },
        {
          id: 'profile',
          label: 'Profile & Support',
          icon: UserIcon,
        },
      ],
    },
  ];

  const latestUnread = combinedNotifications.find((n) => !n.read);

  const selectSection = (id: AccountSection) => {
    setActiveSection(id);
    setMobileSidebarOpen(false);
  };

  const renderSidebarNav = () => (
    <div className="bg-white border border-black/8 flex flex-col">
      {/* User Summary */}
      <div className="p-5 border-b border-black/8 space-y-1">
        <p className="text-xs text-[#B8860B] font-medium">
          {user?.role === 'admin' ? 'Store Manager' : 'Verified Member'}
        </p>
        <p className="font-serif text-xl font-semibold text-[#0A0A0A] truncate">
          {user?.displayName}
        </p>
        <p className="text-xs text-neutral-500 truncate">
          {user?.email}
        </p>
      </div>

      {/* Grouped Navigation List */}
      <nav aria-label="User dashboard navigation" className="p-3 space-y-5">
        {sidebarItems.map((section) => (
          <div key={section.group} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
              {section.group}
            </p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectSection(item.id)}
                      className={`w-full min-h-[42px] px-3 py-2 text-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0A0A0A] text-white font-medium'
                          : 'text-neutral-700 hover:bg-[#FAF9F6] hover:text-[#0A0A0A]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#C9A44C]' : 'text-neutral-500'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`text-xs font-mono tabular-nums shrink-0 ${
                            item.highlightUnread
                              ? active
                                ? 'text-[#C9A44C] font-bold'
                                : 'text-[#B8860B] font-bold'
                              : active
                                ? 'text-neutral-300'
                                : 'text-neutral-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Quick Store Actions */}
      <div className="p-3 border-t border-black/8 space-y-1.5">
        <button
          type="button"
          onClick={() => onNavigate('shop')}
          className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-[#0A0A0A] hover:bg-[#FAF9F6] flex items-center justify-between cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingBag className="w-3.5 h-3.5 text-[#B8860B]" />
            <span>Browse Menswear</span>
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('checkout')}
          className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-[#0A0A0A] hover:bg-[#FAF9F6] flex items-center justify-between cursor-pointer"
        >
          <span>Checkout Bag</span>
          <span className="font-mono tabular-nums text-neutral-500">{cartCount}</span>
        </button>
        {user && (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  const renderAuthCard = () => (
    <div className="bg-white border border-black/8 p-7 space-y-5 max-w-xl">
      <div className="flex border border-black/10 bg-[#FAF9F6] p-1">
        <button
          type="button"
          onClick={() => {
            setAuthMode('register');
            setAuthError('');
            setDuplicateDetected(false);
          }}
          className={`flex-1 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
            authMode === 'register'
              ? 'bg-[#0A0A0A] text-white'
              : 'text-neutral-600 hover:text-[#0A0A0A]'
          }`}
        >
          Register
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('login');
            setAuthError('');
            setDuplicateDetected(false);
          }}
          className={`flex-1 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
            authMode === 'login'
              ? 'bg-[#0A0A0A] text-white'
              : 'text-neutral-600 hover:text-[#0A0A0A]'
          }`}
        >
          Sign In
        </button>
      </div>

      <div className="space-y-1">
        <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
          {authMode === 'register' ? 'Create Your Ifa Fashion Account' : 'Welcome Back'}
        </h2>
        <p className="text-xs text-neutral-600">
          {authMode === 'register'
            ? 'Register once with your email and phone number to receive live order alerts, save your wishlist, and track deliveries.'
            : 'Sign in with your email and password or Google account.'}
        </p>
      </div>

      <form onSubmit={handleAuthSubmit} noValidate className="space-y-3.5">
        {authMode === 'register' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Abebe Kebede"
                className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0910624704"
                className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1">
            Email Address *
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1">
            Password * (min. 6 characters)
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
          />
        </div>

        {authError && (
          <div
            role="alert"
            className="text-xs text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 space-y-2"
          >
            <p>{authError}</p>
            {duplicateDetected && authMode === 'register' && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                  setDuplicateDetected(false);
                  setPassword('');
                }}
                className="font-semibold underline text-[#0A0A0A] hover:text-[#B8860B] cursor-pointer"
              >
                Switch to Sign In with this email
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={authBusy}
          className="w-full py-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
        >
          {authBusy
            ? 'Please wait...'
            : authMode === 'register'
              ? 'Create Account'
              : 'Sign In'}
        </button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-black/10" />
        <span className="shrink mx-3 text-xs text-neutral-400">or</span>
        <div className="flex-grow border-t border-black/10" />
      </div>

      <button
        type="button"
        disabled={authBusy}
        onClick={() => void handleGoogle()}
        className="w-full py-3 px-4 border border-[#0A0A0A] text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
      >
        Continue with Google
      </button>
    </div>
  );

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        {/* Pre-Login Public Client Portal (No Sidebar) */}
        <div className="border-b border-black/8 pb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
              Client Portal
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A]">
              Register, Sign In & Order Tracking
            </h1>
            <p className="text-sm text-neutral-600">
              Sign in or create an account to access your personal dashboard, live order notifications, and saved wardrobe.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="px-4 py-2.5 border border-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Browse Menswear</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Two-Column Public Layout: Auth Form + Shipment Tracker */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6">{renderAuthCard()}</div>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-black/8 p-7 space-y-5">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.16em] text-[#B8860B] font-semibold">
                  Order Status & Tracking
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                  Track Your Shipment
                </h2>
                <p className="text-xs text-neutral-500">
                  Enter your order reference and checkout email to check delivery progress.
                </p>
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
                  className="sm:col-span-4 px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
                <button
                  type="submit"
                  disabled={trackingBusy}
                  className="sm:col-span-3 px-4 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#B8860B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{trackingBusy ? 'Checking...' : 'Track'}</span>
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
                          <span
                            className={`capitalize block ${
                              completed ? 'font-semibold text-[#0A0A0A]' : 'text-neutral-400'
                            }`}
                          >
                            {step === 'tailoring' ? 'Preparing' : step}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-neutral-600">
                    {trackedOrder.trackingNote ||
                      'Preparing at Ifa Fashion (Burayu Dire, beside Commercial Bank of Ethiopia).'}
                  </p>
                </div>
              )}
            </div>

            <div className="bg-white border border-black/8 p-7 space-y-3 text-xs text-neutral-600">
              <p className="font-serif text-lg font-semibold text-[#0A0A0A]">
                Direct Boutique Support
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#B8860B] shrink-0 mt-0.5" />
                <span>{CONTACT_INFO.street}</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#B8860B]" />
                  <a href={CONTACT_INFO.phoneHref} className="font-mono underline text-[#0A0A0A]">
                    {CONTACT_INFO.phoneDisplay}
                  </a>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#B8860B]" />
                  <a
                    href={CONTACT_INFO.telegramChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#0A0A0A]"
                  >
                    {CONTACT_INFO.telegramChannelHandle} · {CONTACT_INFO.telegramUsername}
                  </a>
                </span>
              </p>
            </div>
          </div>
        </div>

        {wishlistProducts.length > 0 && (
          <div className="space-y-5 pt-4 border-t border-black/8">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                Saved Wishlist ({wishlistProducts.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="text-xs font-medium text-[#B8860B] hover:underline cursor-pointer"
              >
                Browse Store
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {wishlistProducts.map((product) => (
                <div
                  key={product.id}
                  className="bg-white border border-black/8 p-4 flex gap-4 items-center"
                >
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
                    <p className="text-sm font-semibold tabular-nums">
                      {formatEtb(product.priceEtb)}
                    </p>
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
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header Bar (Authenticated Dashboard Only) */}
      <div className="border-b border-black/8 pb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
            Client Dashboard
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A]">
            Welcome, {user.displayName}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchAccountData(false)}
            disabled={syncing}
            className="px-3.5 py-2 border border-black/15 bg-white text-xs font-medium text-[#0A0A0A] hover:border-[#B8860B] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>Sync Updates</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('notifications')}
            className="px-3.5 py-2 border border-black/15 bg-white text-xs font-medium text-[#0A0A0A] hover:border-[#B8860B] transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#B8860B]" />
            <span>Alerts</span>
            {unreadCount > 0 && (
              <span className="font-mono font-bold tabular-nums text-[#B8860B]">{unreadCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            aria-label="Toggle dashboard menu"
            className="lg:hidden px-3 py-2 bg-[#0A0A0A] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {mobileSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span>Menu</span>
          </button>
        </div>
      </div>

      {/* Responsive Sidebar + Main Content */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        <aside
          className={`w-full lg:w-64 shrink-0 lg:sticky lg:top-24 ${
            mobileSidebarOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {renderSidebarNav()}
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Live Unread Alert Banner */}
          {latestUnread && activeSection !== 'notifications' && (
            <div className="bg-[#0A0A0A] text-[#FAF9F6] border border-[#C9A44C]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Bell className="w-4 h-4 text-[#C9A44C] mt-0.5 shrink-0" />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs text-[#C9A44C] font-medium">
                    {unreadCount} unread {unreadCount === 1 ? 'notification' : 'notifications'} · {latestUnread.title}
                  </p>
                  <p className="text-sm text-neutral-200">{latestUnread.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {latestUnread.orderNumber ? (
                  <button
                    type="button"
                    onClick={() =>
                      openOrderTrackerFor(latestUnread.orderNumber!, latestUnread.recipientEmail)
                    }
                    className="px-3.5 py-2 bg-[#C9A44C] text-[#0A0A0A] text-xs font-semibold hover:bg-[#d8b765] transition-colors cursor-pointer"
                  >
                    Track Order
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSection('notifications')}
                    className="px-3.5 py-2 bg-[#C9A44C] text-[#0A0A0A] text-xs font-semibold hover:bg-[#d8b765] transition-colors cursor-pointer"
                  >
                    View Alerts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleMarkNotificationRead(latestUnread.id)}
                  className="px-3 py-2 border border-white/25 text-xs text-white hover:border-[#C9A44C] transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* 1. Dashboard Overview */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {authSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{authSuccess}</span>
                </div>
              )}

                  {/* Summary Metrics */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveSection('orders')}
                      className="bg-white border border-black/8 p-5 text-left hover:border-[#B8860B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-neutral-500">Total Orders</p>
                      <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A] mt-1">
                        {mergedOrders.length}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('notifications')}
                      className="bg-white border border-black/8 p-5 text-left hover:border-[#B8860B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-neutral-500">Unread Notifications</p>
                      <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A] mt-1">
                        {unreadCount}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('wishlist')}
                      className="bg-white border border-black/8 p-5 text-left hover:border-[#B8860B] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-neutral-500">Saved Wishlist</p>
                      <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A] mt-1">
                        {wishlistProducts.length}
                      </p>
                    </button>
                  </div>

                  {/* Recent Orders & Recent Alerts side-by-side */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="bg-white border border-black/8 p-6 space-y-4">
                      <div className="flex items-center justify-between border-b border-black/8 pb-3">
                        <h2 className="font-serif text-xl font-semibold text-[#0A0A0A]">
                          Recent Orders
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveSection('orders')}
                          className="text-xs font-medium text-[#B8860B] hover:underline cursor-pointer"
                        >
                          View All
                        </button>
                      </div>
                      {mergedOrders.length === 0 ? (
                        <div className="py-6 space-y-3">
                          <p className="text-sm text-neutral-500">
                            You have not placed an order yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => onNavigate('shop')}
                            className="px-4 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                          >
                            Shop Men’s Collection
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-black/8">
                          {mergedOrders.slice(0, 4).map((ord) => (
                            <div
                              key={ord.orderNumber}
                              className="py-3 flex items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <p className="font-mono font-semibold text-[#0A0A0A]">
                                  #{ord.orderNumber}
                                </p>
                                <p className="text-xs text-neutral-500">
                                  {formatShortDate(ord.createdAt)} · {ord.orderStatus}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-semibold tabular-nums">{formatEtb(ord.totalEtb)}</p>
                                <button
                                  type="button"
                                  onClick={() => openOrderTrackerFor(ord.orderNumber, ord.customerEmail)}
                                  className="text-xs text-[#B8860B] hover:underline cursor-pointer"
                                >
                                  Track
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-black/8 p-6 space-y-4">
                      <div className="flex items-center justify-between border-b border-black/8 pb-3">
                        <h2 className="font-serif text-xl font-semibold text-[#0A0A0A]">
                          Recent Notifications
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveSection('notifications')}
                          className="text-xs font-medium text-[#B8860B] hover:underline cursor-pointer"
                        >
                          Open Inbox
                        </button>
                      </div>
                      <div className="divide-y divide-black/8">
                        {combinedNotifications.slice(0, 4).map((notif) => (
                          <div key={notif.id} className="py-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium text-[#0A0A0A] truncate">
                                {!notif.read ? 'New · ' : ''}{notif.title}
                              </p>
                              <span className="text-[11px] text-neutral-400 shrink-0">
                                {formatShortDate(notif.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-neutral-600 line-clamp-2">{notif.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
            </div>
          )}

          {/* 2. Notifications Inbox */}
          {activeSection === 'notifications' && (
            <div className="bg-white border border-black/8 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                    Your Notifications ({combinedNotifications.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Order confirmations, delivery updates, and store alerts for your account.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center bg-[#FAF9F6] border border-black/10 p-0.5">
                    {(['all', 'unread', 'orders'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setNotifFilter(tab)}
                        className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                          notifFilter === tab
                            ? 'bg-[#0A0A0A] text-white'
                            : 'text-neutral-600 hover:text-[#0A0A0A]'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="px-3.5 py-2 border border-[#0A0A0A] text-xs font-medium hover:bg-[#0A0A0A] hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark All Read</span>
                    </button>
                  )}
                </div>
              </div>

              {filteredNotifications.length === 0 ? (
                <p className="text-sm text-neutral-500 py-8 text-center">
                  No notifications match this filter.
                </p>
              ) : (
                <div className="divide-y divide-black/8">
                  {filteredNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`py-4 px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        notif.read ? 'opacity-75' : 'bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {!notif.read && (
                            <span className="font-semibold text-[#B8860B]">Unread ·</span>
                          )}
                          <span className="font-semibold text-sm text-[#0A0A0A]">
                            {notif.title}
                          </span>
                          <span className="text-neutral-400">
                            · {formatShortDate(notif.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-700 leading-relaxed">{notif.message}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {notif.orderNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              openOrderTrackerFor(notif.orderNumber!, notif.recipientEmail)
                            }
                            className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-medium cursor-pointer"
                          >
                            Track Order
                          </button>
                        )}
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkNotificationRead(notif.id)}
                            className="px-3 py-1.5 border border-black/15 text-xs text-neutral-700 hover:border-[#0A0A0A] cursor-pointer"
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Orders History */}
          {activeSection === 'orders' && (
            <div className="bg-white border border-black/8 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                    Your Orders ({mergedOrders.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    All orders placed under your account or current session.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="px-4 py-2 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  New Order
                </button>
              </div>

              {mergedOrders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-neutral-500">
                    No orders found yet. Browse our Nike & Jordan sneakers, trousers, shirts, watches, and jackets.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('shop')}
                    className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Browse Collection
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-black/8 border border-black/8">
                  {mergedOrders.map((ord) => (
                    <div
                      key={ord.orderNumber}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#0A0A0A]">
                            #{ord.orderNumber}
                          </span>
                          <span className="text-xs text-neutral-500">
                            · {formatShortDate(ord.createdAt)} · {ord.paymentMethod.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600">
                          {ord.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                        </p>
                        {ord.trackingNote && (
                          <p className="text-xs text-neutral-500">{ord.trackingNote}</p>
                        )}
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="sm:text-right">
                          <p className="font-semibold tabular-nums">{formatEtb(ord.totalEtb)}</p>
                          <p className="text-xs text-[#B8860B] capitalize">
                            {ord.orderStatus} · {ord.paymentStatus.replace('_', ' ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openOrderTrackerFor(ord.orderNumber, ord.customerEmail)}
                          className="px-3 py-1.5 border border-black/15 text-xs font-medium hover:border-[#0A0A0A] cursor-pointer"
                        >
                          Track Status
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. Track Shipment */}
          {activeSection === 'track' && (
            <div className="bg-white border border-black/8 p-7 space-y-6">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-[0.16em] text-[#B8860B] font-semibold">
                  Order Status & Tracking
                </p>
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
                  className="sm:col-span-4 px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
                <button
                  type="submit"
                  disabled={trackingBusy}
                  className="sm:col-span-3 px-4 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#B8860B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{trackingBusy ? 'Checking...' : 'Track'}</span>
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
                          <span
                            className={`capitalize block ${
                              completed ? 'font-semibold text-[#0A0A0A]' : 'text-neutral-400'
                            }`}
                          >
                            {step === 'tailoring' ? 'Preparing' : step}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-neutral-600">
                    {trackedOrder.trackingNote ||
                      'Preparing at Ifa Fashion (Burayu Dire, beside Commercial Bank of Ethiopia).'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 5. Saved Wishlist */}
          {activeSection === 'wishlist' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-black/8 pb-4">
                <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                  Saved Wishlist ({wishlistProducts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="text-xs font-medium text-[#B8860B] hover:underline cursor-pointer"
                >
                  Browse Store
                </button>
              </div>

              {wishlistProducts.length === 0 ? (
                <div className="bg-white border border-black/8 p-10 text-center space-y-3">
                  <p className="text-sm text-neutral-600">
                    You have not saved any pieces yet. Tap the heart icon on any item to curate your wardrobe.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('shop')}
                    className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Browse Men’s Collection
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {wishlistProducts.map((product) => (
                    <div
                      key={product.id}
                      className="bg-white border border-black/8 p-4 flex gap-4 items-center"
                    >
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
                        <p className="text-sm font-semibold tabular-nums">
                          {formatEtb(product.priceEtb)}
                        </p>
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
            </div>
          )}

          {/* 6. Profile & Store Support */}
          {activeSection === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleProfileSave} className="bg-white border border-black/8 p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-black/8 pb-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                      Account Information
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Signed in via {user.provider === 'firebase' ? 'Google Account' : 'Email / Password'} ({user.email})
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="0910624704"
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm font-mono focus:outline-none focus:border-[#B8860B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      value={profileCity}
                      onChange={(e) => setProfileCity(e.target.value)}
                      placeholder="Burayu Dire / Addis Ababa"
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Sub-City / Area
                    </label>
                    <input
                      type="text"
                      value={profileSubCity}
                      onChange={(e) => setProfileSubCity(e.target.value)}
                      placeholder="Dire / Bole / Yeka"
                      className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Delivery Address
                  </label>
                  <input
                    type="text"
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    placeholder="Street, landmark, or building"
                    className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                  />
                </div>

                {profileErr && (
                  <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                    {profileErr}
                  </p>
                )}
                {profileMsg && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                    {profileMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </form>

              <div className="bg-white border border-black/8 p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                  Ifa Fashion Support
                </h2>
                <div className="space-y-3 text-sm text-neutral-700">
                  <p className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#B8860B] mt-0.5 shrink-0" />
                    <span>{CONTACT_INFO.street}</span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#B8860B] shrink-0" />
                    <a href={CONTACT_INFO.phoneHref} className="font-mono underline text-[#0A0A0A]">
                      {CONTACT_INFO.phoneDisplay}
                    </a>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <Send className="w-4 h-4 text-[#B8860B] shrink-0" />
                    <a
                      href={CONTACT_INFO.telegramChannelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-[#0A0A0A]"
                    >
                      {CONTACT_INFO.telegramChannelHandle} · {CONTACT_INFO.telegramUsername}
                    </a>
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="px-4 py-2.5 border border-[#0A0A0A] text-xs font-semibold uppercase tracking-wider hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer"
                  >
                    Send Direct Message
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
