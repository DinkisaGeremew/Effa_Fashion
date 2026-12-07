import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCheck,
  FolderPlus,
  ImagePlus,
  Layers,
  Lock,
  LogOut,
  Menu,
  PackageCheck,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AdminNotification,
  Category,
  Coupon,
  Inquiry,
  Order,
  OrderStatus,
  Product,
  UserProfile,
} from '../types';
import { BRAND_LOGO_IMAGE } from '../data/catalog';
import { auth } from '../lib/firebase';
import { formatEtb, formatShortDate, slugify } from '../lib/format';
import { safeFetchJson } from '../lib/api';

interface AdminDashboardProps {
  user: UserProfile | null;
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  products: Product[];
  categories: Category[];
  orders: Order[];
  coupons: Coupon[];
  customers: UserProfile[];
  inquiries: Inquiry[];
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToStore: () => void;
  onNotifyAdmin?: (msg: string) => void;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSaveCategory: (cat: Category, isNew: boolean) => Promise<void>;
  onDeleteCategory: (catId: string) => Promise<void>;
  onUpdateOrderStatus: (orderNumber: string, orderStatus: OrderStatus, trackingNote: string) => Promise<void>;
  onSaveCoupon: (coupon: Coupon, isNew: boolean) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
}

type AdminTab =
  | 'analytics'
  | 'notifications'
  | 'orders'
  | 'customers'
  | 'products'
  | 'categories'
  | 'coupons';

function compressImageToDataUrl(file: File, maxDim = 1000, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return reject(new Error('Empty image file.'));
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(rawDataUrl);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  adminToken,
  onAdminTokenChange,
  products,
  categories,
  orders,
  coupons,
  customers,
  inquiries,
  onGoogleSignIn,
  onSignOut,
  onBackToStore,
  onNotifyAdmin,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onUpdateOrderStatus,
  onSaveCoupon,
  onDeleteCoupon,
}) => {
  const [passcodeStatus, setPasscodeStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [serverOrders, setServerOrders] = useState<Order[]>([]);
  const [serverCustomers, setServerCustomers] = useState<UserProfile[]>([]);
  const [serverInquiries, setServerInquiries] = useState<Inquiry[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [localReadIds, setLocalReadIds] = useState<Set<string>>(new Set());
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'orders' | 'customers' | 'low_stock'>('all');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  // Product editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState(categories[0]?.name || 'Shoes (Nike & Jordan)');
  const [pPrice, setPPrice] = useState('9500');
  const [pStock, setPStock] = useState('15');
  const [pSku, setPSku] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pSizes, setPSizes] = useState('40, 41, 42, 43, 44');
  const [pColors, setPColors] = useState('White / Black / Red');
  const [pImages, setPImages] = useState<string[]>(['/src/assets/images/product_mens_jordan_nike_shoes_1796631908642.jpg']);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [pFeatured, setPFeatured] = useState(true);
  const [pNewArrival, setPNewArrival] = useState(true);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState('');
  const [productErr, setProductErr] = useState('');

  // Category state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [couponPercent, setCouponPercent] = useState('10');
  const [couponMin, setCouponMin] = useState('0');
  const [couponDesc, setCouponDesc] = useState('');

  const isAuthorizedAdmin = user?.role === 'admin' || Boolean(adminToken);

  useEffect(() => {
    safeFetchJson<{ envConfigured: boolean; claimed: boolean }>('/api/auth/admin/status')
      .then((res) => {
        if (res.ok && res.data) setPasscodeStatus(res.data);
        else setPasscodeStatus({ envConfigured: false, claimed: false });
      })
      .catch(() => setPasscodeStatus({ envConfigured: false, claimed: false }));
  }, []);

  const handlePasscodeAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint =
        passcodeStatus && !passcodeStatus.claimed
          ? '/api/auth/admin/claim'
          : '/api/auth/admin/login';
      const res = await safeFetchJson<{ token?: string; error?: string }>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok || !res.data?.token) {
        throw new Error(res.error || 'Admin verification failed.');
      }
      onAdminTokenChange(res.data.token);
      if (passcodeStatus && !passcodeStatus.claimed) {
        setPasscodeStatus({ ...passcodeStatus, claimed: true });
      }
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminSignOut = async () => {
    onAdminTokenChange(null);
    setServerOrders([]);
    setServerCustomers([]);
    setServerInquiries([]);
    setNotifications([]);
    setLocalReadIds(new Set());
    seenNotifIdsRef.current = null;
    await onSignOut();
  };

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    if (adminToken) return adminToken;
    if (user?.role === 'admin' && auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [adminToken, user?.role]);

  const fetchAdminOverview = useCallback(
    async (silent = false) => {
      const token = await getBearerToken();
      if (!token) return;
      if (!silent) setSyncing(true);
      try {
        const res = await safeFetchJson<{
          orders?: Order[];
          customers?: UserProfile[];
          inquiries?: Inquiry[];
          notifications?: AdminNotification[];
          unreadCount?: number;
        }>('/api/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && res.data) {
          setServerOrders(res.data.orders || []);
          setServerCustomers(res.data.customers || []);
          setServerInquiries(res.data.inquiries || []);
          const nextNotifs = res.data.notifications || [];
          setNotifications(nextNotifs);

          if (seenNotifIdsRef.current === null) {
            seenNotifIdsRef.current = new Set(nextNotifs.map((n) => n.id));
          } else {
            const freshUnread = nextNotifs.filter(
              (n) => !n.read && !seenNotifIdsRef.current!.has(n.id)
            );
            nextNotifs.forEach((n) => seenNotifIdsRef.current!.add(n.id));
            if (freshUnread.length > 0 && onNotifyAdmin) {
              onNotifyAdmin(`${freshUnread[0].title}: ${freshUnread[0].message}`);
            }
          }
        }
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [getBearerToken, onNotifyAdmin]
  );

  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    void fetchAdminOverview(false);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAdminOverview(true);
      }
    }, 8000);
    return () => window.clearInterval(intervalId);
  }, [isAuthorizedAdmin, fetchAdminOverview]);

  const handleMarkNotificationRead = async (id: string) => {
    setLocalReadIds((prev) => new Set(prev).add(id));
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const token = await getBearerToken();
    if (!token || id.startsWith('local_')) return;
    const res = await safeFetchJson<{ notifications?: AdminNotification[] }>(
      `/api/admin/notifications/${encodeURIComponent(id)}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok && res.data?.notifications) {
      setNotifications(res.data.notifications);
    }
  };

  const handleMarkAllRead = async () => {
    setLocalReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      mergedOrders.forEach((o) => next.add(`local_ord_${o.orderNumber.toUpperCase()}`));
      products.filter((p) => p.stock <= 5).forEach((p) => next.add(`local_stock_${p.id}`));
      return next;
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const token = await getBearerToken();
    if (!token) return;
    await safeFetchJson('/api/admin/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  const handleOrderStatusChange = async (
    orderNumber: string,
    orderStatus: OrderStatus,
    trackingNote: string
  ) => {
    setServerOrders((prev) =>
      prev.map((o) =>
        o.orderNumber === orderNumber
          ? { ...o, orderStatus, trackingNote, updatedAt: new Date().toISOString() }
          : o
      )
    );
    const token = await getBearerToken();
    if (token) {
      await safeFetchJson(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderStatus, trackingNote }),
      });
    }
    await onUpdateOrderStatus(orderNumber, orderStatus, trackingNote);
  };

  const mergedOrders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of orders) {
      if (o?.orderNumber) map.set(o.orderNumber.toUpperCase(), o);
    }
    for (const o of serverOrders) {
      if (o?.orderNumber) {
        const key = o.orderNumber.toUpperCase();
        if (!map.has(key)) {
          map.set(key, o);
        } else {
          const existing = map.get(key)!;
          if ((o.updatedAt || '') >= (existing.updatedAt || '')) {
            map.set(key, o);
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [orders, serverOrders]);

  const mergedCustomers = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const c of customers) {
      if (c?.email) map.set(c.email.toLowerCase(), c);
    }
    for (const c of serverCustomers) {
      if (c?.email) {
        const key = c.email.toLowerCase();
        const existing = map.get(key);
        if (!existing) {
          map.set(key, c);
        } else {
          map.set(key, {
            ...existing,
            displayName: c.displayName || existing.displayName,
            phone: existing.phone || c.phone,
            city: existing.city || c.city,
            subCity: existing.subCity || c.subCity,
            address: existing.address || c.address,
            createdAt: existing.createdAt || c.createdAt,
            provider: c.provider || existing.provider,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [customers, serverCustomers]);

  const mergedInquiries = useMemo(() => {
    const map = new Map<string, Inquiry>();
    for (const inq of [...serverInquiries, ...inquiries]) {
      if (inq?.id && !map.has(inq.id)) map.set(inq.id, inq);
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }, [inquiries, serverInquiries]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return mergedCustomers;
    return mergedCustomers.filter(
      (c) =>
        (c.displayName || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [mergedCustomers, customerSearch]);

  const analytics = useMemo(() => {
    const totalRevenue = mergedOrders.reduce((s, o) => s + (o.orderStatus === 'cancelled' ? 0 : o.totalEtb), 0);
    const totalUnitsStock = products.reduce((s, p) => s + p.stock, 0);
    const lowStock = products.filter((p) => p.stock <= 5);
    const avgOrder = mergedOrders.length > 0 ? Math.round(totalRevenue / mergedOrders.length) : 0;

    const methodCounts: Record<string, number> = {
      chapa: 0,
      telebirr: 0,
      cbe_birr: 0,
      cod: 0,
    };
    mergedOrders.forEach((o) => {
      methodCounts[o.paymentMethod] = (methodCounts[o.paymentMethod] || 0) + o.totalEtb;
    });

    const maxMethodVal = Math.max(1, ...Object.values(methodCounts));

    return {
      totalRevenue,
      totalUnitsStock,
      lowStock,
      avgOrder,
      methodCounts,
      maxMethodVal,
    };
  }, [mergedOrders, products]);

  const combinedNotifications = useMemo(() => {
    const list: AdminNotification[] = [...notifications];
    const seenOrderNums = new Set(
      list.filter((n) => n.orderNumber).map((n) => n.orderNumber!.toUpperCase())
    );
    for (const ord of mergedOrders) {
      const key = ord.orderNumber.toUpperCase();
      if (!seenOrderNums.has(key)) {
        list.push({
          id: `local_ord_${key}`,
          type: 'new_order',
          title: `Order #${ord.orderNumber}`,
          message: `${ord.customerName} (${ord.customerPhone || ord.customerEmail}) placed a ${formatEtb(ord.totalEtb)} order.`,
          orderNumber: ord.orderNumber,
          customerEmail: ord.customerEmail,
          customerPhone: ord.customerPhone,
          amountEtb: ord.totalEtb,
          read: localReadIds.has(`local_ord_${key}`),
          createdAt: ord.createdAt,
        });
      }
    }
    const existingLowStockText = new Set(
      list.filter((n) => n.type === 'low_stock').map((n) => n.title)
    );
    for (const lowProd of analytics.lowStock) {
      const title = `Low Stock: ${lowProd.name}`;
      if (!existingLowStockText.has(title)) {
        const lid = `local_stock_${lowProd.id}`;
        list.push({
          id: lid,
          type: 'low_stock',
          title,
          message: `${lowProd.name} (${lowProd.sku}) has only ${lowProd.stock} units remaining.`,
          read: localReadIds.has(lid),
          createdAt: new Date().toISOString(),
        });
      }
    }
    return list
      .map((n) => (localReadIds.has(n.id) ? { ...n, read: true } : n))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [notifications, mergedOrders, analytics.lowStock, localReadIds]);

  const unreadCount = useMemo(
    () => combinedNotifications.filter((n) => !n.read).length,
    [combinedNotifications]
  );

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'unread') return combinedNotifications.filter((n) => !n.read);
    if (notifFilter === 'orders') return combinedNotifications.filter((n) => n.type === 'new_order');
    if (notifFilter === 'customers') {
      return combinedNotifications.filter(
        (n) => n.type === 'new_customer' || n.type === 'new_inquiry'
      );
    }
    if (notifFilter === 'low_stock') return combinedNotifications.filter((n) => n.type === 'low_stock');
    return combinedNotifications;
  }, [combinedNotifications, notifFilter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 6 - pImages.length));
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingImages(true);
    setProductErr('');
    try {
      const token = await getBearerToken();
      const uploadedUrls: string[] = [];

      for (const file of files) {
        const compressedDataUrl = await compressImageToDataUrl(file);
        if (token) {
          const res = await safeFetchJson<{ url?: string; error?: string }>('/api/admin/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ filename: file.name, dataUrl: compressedDataUrl }),
          });
          if (!res.isHtmlFallback && res.ok && res.data?.url) {
            uploadedUrls.push(res.data.url);
            continue;
          }
          if (!res.isHtmlFallback && !res.ok) {
            throw new Error(res.error || 'Failed to upload image.');
          }
        }
        uploadedUrls.push(compressedDataUrl);
      }

      if (uploadedUrls.length > 0) {
        setPImages((prev) => [...prev, ...uploadedUrls].slice(0, 6));
      }
    } catch (err) {
      setProductErr(err instanceof Error ? err.message : 'Unable to process image upload.');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleAddImageUrl = () => {
    const url = newImageUrl.trim();
    if (!url || pImages.length >= 6) return;
    setPImages((prev) => [...prev, url]);
    setNewImageUrl('');
  };

  const resetProductForm = () => {
    setEditingId(null);
    setPName('');
    setPCategory(categories[0]?.name || 'Shoes (Nike & Jordan)');
    setPPrice('9500');
    setPStock('15');
    setPSku('');
    setPDescription('');
    setPSizes('40, 41, 42, 43, 44');
    setPColors('White / Black / Red');
    setPImages(['/src/assets/images/product_mens_jordan_nike_shoes_1796631908642.jpg']);
    setPFeatured(true);
    setPNewArrival(true);
    setPBestSeller(false);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setPName(p.name);
    setPCategory(p.category);
    setPPrice(String(p.priceEtb));
    setPStock(String(p.stock));
    setPSku(p.sku);
    setPDescription(p.description);
    setPSizes(p.sizes.join(', '));
    setPColors(p.colors.join(', '));
    setPImages(p.images);
    setPFeatured(p.featured);
    setPNewArrival(p.newArrival);
    setPBestSeller(p.bestSeller);
    setProductMsg('');
    setProductErr('');
    setActiveTab('products');
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProduct || uploadingImages) return;
    setProductMsg('');
    setProductErr('');

    const cleanName = pName.trim();
    const cleanDesc = pDescription.trim();
    const cleanSizes = pSizes.split(',').map((s) => s.trim()).filter(Boolean);
    const cleanColors = pColors.split(',').map((c) => c.trim()).filter(Boolean);

    if (cleanName.length < 2) {
      setProductErr('Product name must be at least 2 characters.');
      return;
    }
    if (cleanDesc.length < 10) {
      setProductErr('Please enter a product description of at least 10 characters.');
      return;
    }
    if (cleanSizes.length === 0 || cleanColors.length === 0) {
      setProductErr('Please provide at least one size and one color.');
      return;
    }

    const baseSlug = slugify(cleanName) || `item-${Date.now().toString().slice(-4)}`;
    const id = editingId || `ifa-${baseSlug}-${Date.now().toString().slice(-4)}`;
    const product: Product = {
      id,
      name: cleanName,
      slug: baseSlug,
      category: pCategory,
      priceEtb: Math.max(0, Number(pPrice) || 0),
      description: cleanDesc,
      images: pImages.length > 0 ? pImages : ['/src/assets/images/product_mens_jordan_nike_shoes_1796631908642.jpg'],
      sizes: cleanSizes,
      colors: cleanColors,
      sku: pSku.trim() || `IFA-${Date.now().toString().slice(-4)}`,
      stock: Math.max(0, Math.floor(Number(pStock) || 0)),
      featured: pFeatured,
      newArrival: pNewArrival,
      bestSeller: pBestSeller,
      ratingAvg: 5.0,
      reviewCount: 0,
    };

    setSavingProduct(true);
    try {
      await onSaveProduct(product, !editingId);
      setProductMsg(editingId ? 'Product updated and saved to database.' : 'Product created and saved to catalog.');
      resetProductForm();
    } catch (err) {
      setProductErr(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-black/10 p-8 space-y-6 shadow-sm">
          <div className="flex items-center gap-3 pb-4 border-b border-black/8">
            <img
              src={BRAND_LOGO_IMAGE}
              alt="Ifa Fashion logo"
              referrerPolicy="no-referrer"
              className="w-11 h-11 object-contain bg-white border border-black/10 p-0.5 shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Private Admin URL</span>
              </div>
              <h1 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                Ifa Fashion Admin Console
              </h1>
            </div>
          </div>

          <p className="text-xs text-neutral-600 leading-relaxed">
            Sign in with the store owner Google account or enter the administrator passcode to manage products, orders, and inventory.
          </p>

          <button
            type="button"
            onClick={() => void onGoogleSignIn()}
            className="w-full py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
          >
            Sign In with Owner Google Account
          </button>

          <form onSubmit={handlePasscodeAuth} className="space-y-3 pt-4 border-t border-black/8">
            <label className="block text-xs font-medium text-neutral-700">
              {passcodeStatus && !passcodeStatus.claimed
                ? 'First-Run Setup: Create Admin Passcode (min. 8 chars)'
                : 'Administrator Passcode'}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />
            {authError && <p className="text-xs text-red-700">{authError}</p>}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3 border border-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer"
            >
              {passcodeStatus && !passcodeStatus.claimed ? 'Claim Admin Access' : 'Unlock Admin Console'}
            </button>
          </form>

          <div className="pt-4 border-t border-black/8 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Public Store</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void handleAdminSignOut()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sidebarGroups: Array<{
    group: string;
    items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      count?: number;
      highlight?: boolean;
    }>;
  }> = [
    {
      group: 'Operations',
      items: [
        { id: 'analytics', label: 'Overview & Analytics', icon: BarChart3 },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          count: unreadCount > 0 ? unreadCount : undefined,
          highlight: unreadCount > 0,
        },
        {
          id: 'orders',
          label: 'Orders',
          icon: PackageCheck,
          count: mergedOrders.length > 0 ? mergedOrders.length : undefined,
        },
        {
          id: 'customers',
          label: 'Customers & Inquiries',
          icon: Users,
          count: mergedCustomers.length > 0 ? mergedCustomers.length : undefined,
        },
      ],
    },
    {
      group: 'Catalog & Promos',
      items: [
        {
          id: 'products',
          label: 'Products & Inventory',
          icon: Layers,
          count: products.length,
        },
        {
          id: 'categories',
          label: 'Categories',
          icon: FolderPlus,
          count: categories.length,
        },
        {
          id: 'coupons',
          label: 'Coupons & Promos',
          icon: Tag,
          count: coupons.length,
        },
      ],
    },
  ];

  const latestUnread = combinedNotifications.find((n) => !n.read);

  const selectTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setMobileSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      <header className="bg-[#0A0A0A] text-[#FAF9F6] border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle admin sidebar menu"
              className="lg:hidden p-2 border border-white/25 text-white hover:border-[#C9A44C] cursor-pointer shrink-0"
            >
              {mobileSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <img
              src={BRAND_LOGO_IMAGE}
              alt="Ifa Fashion logo"
              referrerPolicy="no-referrer"
              className="h-9 w-9 object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#C9A44C] font-semibold">
                Private Admin Portal
              </p>
              <p className="font-serif text-lg font-semibold text-white truncate">
                Ifa Fashion Operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => selectTab('notifications')}
              aria-label="Open order and customer notifications"
              className="px-3 py-2 border border-white/25 text-xs font-medium text-white hover:border-[#C9A44C] hover:text-[#C9A44C] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#C9A44C]" />
              <span className="hidden sm:inline">Alerts</span>
              {unreadCount > 0 && (
                <span className="font-mono font-bold tabular-nums text-[#C9A44C]">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => void fetchAdminOverview(false)}
              disabled={syncing}
              aria-label="Refresh orders and customers"
              className="p-2 border border-white/25 text-white hover:border-[#C9A44C] hover:text-[#C9A44C] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="px-3.5 py-2 border border-white/25 text-xs font-medium text-white hover:border-[#C9A44C] hover:text-[#C9A44C] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View Store</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAdminSignOut()}
              className="px-3.5 py-2 bg-[#C9A44C] text-[#0A0A0A] text-xs font-semibold uppercase tracking-wider hover:bg-[#d8b765] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 flex flex-col lg:flex-row gap-8 items-start">
        {/* Admin Sidebar List */}
        <aside
          className={`w-full lg:w-64 shrink-0 lg:sticky lg:top-24 ${
            mobileSidebarOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="bg-white border border-black/10 flex flex-col">
            <div className="p-5 border-b border-black/8 space-y-1">
              <p className="text-xs font-medium text-[#B8860B]">
                Burayu Dire · Beside CBE
              </p>
              <p className="font-serif text-xl font-semibold text-[#0A0A0A]">
                Store Controls
              </p>
              <p className="text-xs text-neutral-500">
                Currency: <span className="font-mono font-semibold text-[#0A0A0A]">ETB</span> · Live Sync
              </p>
            </div>

            <nav aria-label="Admin dashboard navigation" className="p-3 space-y-5">
              {sidebarGroups.map((group) => (
                <div key={group.group} className="space-y-1">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                    {group.group}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => selectTab(item.id)}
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
                                  item.highlight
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

            <div className="p-3 border-t border-black/8 space-y-1 text-xs">
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full min-h-[40px] px-3 py-2 font-medium text-[#0A0A0A] hover:bg-[#FAF9F6] flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#B8860B]" />
                <span>Open Public Storefront</span>
              </button>
              <button
                type="button"
                onClick={() => void handleAdminSignOut()}
                className="w-full min-h-[40px] px-3 py-2 font-medium text-red-700 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-7">
          <div className="border-b border-black/8 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
                Ifa Fashion Operations
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-1">
                Admin Dashboard
              </h1>
            </div>
            <p className="text-xs text-neutral-500">
              Tel: <span className="font-mono text-[#0A0A0A]">0910624704</span> · Telegram <span className="font-mono text-[#0A0A0A]">@ipha_T</span>
            </p>
          </div>

          {/* Live Unread Notification Banner */}
          {latestUnread && activeTab !== 'notifications' && (
            <div className="bg-[#0A0A0A] text-[#FAF9F6] border border-[#C9A44C]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Bell className="w-5 h-5 text-[#C9A44C] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="text-xs text-[#C9A44C] font-semibold">
                    {unreadCount} unread {unreadCount === 1 ? 'alert' : 'alerts'} · {latestUnread.title}
                  </p>
                  <p className="text-sm text-neutral-200">{latestUnread.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    selectTab(
                      latestUnread.type === 'new_order'
                        ? 'orders'
                        : latestUnread.type === 'low_stock'
                          ? 'products'
                          : 'notifications'
                    )
                  }
                  className="px-3.5 py-2 bg-[#C9A44C] text-[#0A0A0A] text-xs font-semibold hover:bg-[#d8b765] transition-colors cursor-pointer"
                >
                  {latestUnread.type === 'new_order'
                    ? 'View Orders'
                    : latestUnread.type === 'low_stock'
                      ? 'Check Stock'
                      : 'Open Alerts'}
                </button>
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

      {/* 1. Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Gross Revenue</p>
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A]">
                {formatEtb(analytics.totalRevenue)}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Total Orders</p>
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A]">
                {mergedOrders.length}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Registered Customers</p>
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A]">
                {mergedCustomers.length}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Total Units in Stock</p>
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A]">
                {analytics.totalUnitsStock}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 bg-white border border-black/8 p-6 space-y-5">
              <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                Ethiopian Payment Channel Volume (ETB)
              </h2>
              <div className="space-y-4">
                {(
                  [
                    { key: 'chapa', label: 'Chapa Gateway' },
                    { key: 'telebirr', label: 'Telebirr' },
                    { key: 'cbe_birr', label: 'CBE Birr' },
                    { key: 'cod', label: 'Cash on Delivery' },
                  ] as const
                ).map((ch) => {
                  const val = analytics.methodCounts[ch.key] || 0;
                  const pct = Math.round((val / analytics.maxMethodVal) * 100);
                  return (
                    <div key={ch.key} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#0A0A0A]">{ch.label}</span>
                        <span className="tabular-nums text-neutral-600">{formatEtb(val)}</span>
                      </div>
                      <div className="h-2.5 bg-[#F3F1EC] w-full overflow-hidden">
                        <div
                          className="h-full bg-[#B8860B] transition-all duration-300"
                          style={{ width: `${val > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-black/8 p-6 space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                Low Inventory Alerts
              </h2>
              {analytics.lowStock.length === 0 ? (
                <p className="text-sm text-neutral-500">All SKUs are well-stocked above 5 units.</p>
              ) : (
                <div className="divide-y divide-black/8">
                  {analytics.lowStock.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-[#0A0A0A]">{p.name}</p>
                        <p className="text-xs font-mono text-neutral-500">{p.sku}</p>
                      </div>
                      <span className="text-xs font-semibold text-amber-700 tabular-nums">
                        {p.stock} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Products & Inventory */}
      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleProductSubmit}
            className="lg:col-span-5 bg-white border border-black/8 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs text-neutral-500 hover:text-[#0A0A0A] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <input
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Product Name"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                className="px-3 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={pSku}
                onChange={(e) => setPSku(e.target.value)}
                placeholder="SKU (e.g. EFFA-009)"
                className="px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min={0}
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Price (ETB)"
                className="px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm tabular-nums"
              />
              <input
                type="number"
                required
                min={0}
                value={pStock}
                onChange={(e) => setPStock(e.target.value)}
                placeholder="Stock Qty"
                className="px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm tabular-nums"
              />
            </div>

            <input
              type="text"
              value={pSizes}
              onChange={(e) => setPSizes(e.target.value)}
              placeholder="Sizes (comma separated: 30, 32, 34 or S, M, L)"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />

            <input
              type="text"
              value={pColors}
              onChange={(e) => setPColors(e.target.value)}
              placeholder="Colors (comma separated)"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />

            <textarea
              rows={3}
              required
              minLength={10}
              value={pDescription}
              onChange={(e) => setPDescription(e.target.value)}
              placeholder="Product editorial description..."
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />

            {/* Multi-Image Upload */}
            <div className="space-y-2.5 p-3.5 bg-[#FAF9F6] border border-black/10">
              <div className="flex items-center justify-between text-xs font-medium text-neutral-700">
                <span>Product Gallery ({pImages.length}/6)</span>
                <label className="inline-flex items-center gap-1 text-[#B8860B] cursor-pointer hover:underline">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload Images</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Or paste image URL"
                  className="flex-1 px-2.5 py-1.5 bg-white border border-black/15 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {pImages.map((img, i) => (
                  <div key={i} className="relative w-14 h-14 border border-black/15 overflow-hidden">
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-0 right-0 bg-black/80 text-white text-[10px] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-neutral-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
                <span>Featured</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={pNewArrival} onChange={(e) => setPNewArrival(e.target.checked)} />
                <span>New Arrival</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={pBestSeller} onChange={(e) => setPBestSeller(e.target.checked)} />
                <span>Best Seller</span>
              </label>
            </div>

            {uploadingImages && (
              <p className="text-xs text-neutral-600">Uploading compressed product image...</p>
            )}
            {productErr && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {productErr}
              </p>
            )}
            {productMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                {productMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingProduct || uploadingImages}
              className="w-full py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingProduct
                ? 'Saving to Database...'
                : editingId
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-black/8 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] border-b border-black/8 text-xs uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="p-4">Piece</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Price (ETB)</th>
                  <th className="p-4">Stock</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/8">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF9F6]">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          className="w-10 h-12 object-cover bg-[#F3F1EC] shrink-0"
                        />
                        <div>
                          <p className="font-medium text-[#0A0A0A]">{p.name}</p>
                          <p className="text-xs font-mono text-neutral-500">{p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-xs text-neutral-600">{p.category}</td>
                    <td className="p-4 tabular-nums font-medium">{formatEtb(p.priceEtb)}</td>
                    <td className="p-4 tabular-nums">
                      <span className={p.stock <= 5 ? 'text-amber-700 font-semibold' : ''}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="text-xs font-medium text-[#0A0A0A] hover:text-[#B8860B] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteProduct(p.id)}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Categories */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              await onSaveCategory(
                {
                  id: `cat-${slugify(catName)}`,
                  name: catName.trim(),
                  slug: slugify(catName),
                  description: catDesc.trim(),
                  sortOrder: categories.length + 1,
                  active: true,
                },
                true
              );
              setCatName('');
              setCatDesc('');
            }}
            className="lg:col-span-4 bg-white border border-black/8 p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl font-semibold">Add Category</h2>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name (e.g. Chinos & Linen)"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Category</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-black/8 divide-y divide-black/8">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-[#0A0A0A]">{cat.name}</p>
                  <p className="text-xs text-neutral-500">{cat.description || cat.slug}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void onSaveCategory({ ...cat, active: !cat.active }, false)}
                    className="text-xs px-3 py-1 border border-black/15 cursor-pointer"
                  >
                    {cat.active ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteCategory(cat.id)}
                    aria-label={`Delete ${cat.name}`}
                    className="text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <div className="bg-white border border-black/8 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 pb-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
                Store Notifications ({combinedNotifications.length})
              </h2>
              <p className="text-xs text-neutral-500">
                Live alerts for new orders, customer registrations, inquiries, and low stock items.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[#FAF9F6] border border-black/10 p-0.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unread', label: 'Unread' },
                    { id: 'orders', label: 'Orders' },
                    { id: 'customers', label: 'Customers' },
                    { id: 'low_stock', label: 'Low Stock' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNotifFilter(f.id)}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      notifFilter === f.id
                        ? 'bg-[#0A0A0A] text-white'
                        : 'text-neutral-600 hover:text-[#0A0A0A]'
                    }`}
                  >
                    {f.label}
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
              No notifications match this filter yet.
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
                      {notif.type === 'low_stock' && (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      )}
                      <span className="font-semibold text-sm text-[#0A0A0A]">{notif.title}</span>
                      <span className="text-neutral-400">
                        · {formatShortDate(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-700">{notif.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {notif.type === 'new_order' && (
                      <button
                        type="button"
                        onClick={() => selectTab('orders')}
                        className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-medium cursor-pointer"
                      >
                        Inspect Order
                      </button>
                    )}
                    {notif.type === 'new_customer' && (
                      <button
                        type="button"
                        onClick={() => selectTab('customers')}
                        className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-medium cursor-pointer"
                      >
                        View Customers
                      </button>
                    )}
                    {notif.type === 'low_stock' && (
                      <button
                        type="button"
                        onClick={() => selectTab('products')}
                        className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-medium cursor-pointer"
                      >
                        Restock Item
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

      {/* 4. Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white border border-black/8 overflow-x-auto">
          {mergedOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              No customer orders have been placed yet. Customer checkouts from phone or desktop appear here immediately.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] border-b border-black/8 text-xs uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="p-4">Order #</th>
                  <th className="p-4">Client & Address</th>
                  <th className="p-4">Items</th>
                  <th className="p-4">Payment</th>
                  <th className="p-4">Total</th>
                  <th className="p-4">Fulfillment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/8">
                {mergedOrders.map((ord) => (
                  <tr key={ord.orderNumber}>
                    <td className="p-4 font-mono text-xs font-semibold align-top">
                      #{ord.orderNumber}
                      <span className="block text-neutral-400 font-sans font-normal mt-0.5">
                        {formatShortDate(ord.createdAt)}
                      </span>
                    </td>
                    <td className="p-4 align-top space-y-0.5">
                      <p className="font-medium text-[#0A0A0A]">{ord.customerName}</p>
                      <p className="text-xs text-neutral-600">
                        {ord.customerPhone && (
                          <a href={`tel:${ord.customerPhone}`} className="font-mono hover:text-[#B8860B] underline">
                            {ord.customerPhone}
                          </a>
                        )}
                        {ord.customerPhone && ord.customerEmail ? ' · ' : ''}
                        {ord.customerEmail}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ord.shippingAddress}{ord.subCity ? `, ${ord.subCity}` : ''}, {ord.city}
                      </p>
                    </td>
                    <td className="p-4 text-xs text-neutral-700 align-top max-w-xs">
                      {ord.items.map((it, idx) => (
                        <p key={idx} className="truncate">
                          {it.quantity}× {it.name} ({it.size})
                        </p>
                      ))}
                    </td>
                    <td className="p-4 text-xs uppercase align-top">
                      {ord.paymentMethod.replace('_', ' ')} ·{' '}
                      <span className="text-[#B8860B] font-semibold">
                        {ord.paymentStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-4 tabular-nums font-semibold align-top">{formatEtb(ord.totalEtb)}</td>
                    <td className="p-4 align-top">
                      <select
                        value={ord.orderStatus}
                        onChange={(e) =>
                          void handleOrderStatusChange(
                            ord.orderNumber,
                            e.target.value as OrderStatus,
                            `Updated to ${e.target.value} by Ifa Fashion Store (Burayu Dire).`
                          )
                        }
                        className="px-3 py-1.5 bg-[#FAF9F6] border border-black/15 text-xs font-medium cursor-pointer"
                      >
                        <option value="processing">Processing</option>
                        <option value="tailoring">Preparing / Fitting</option>
                        <option value="shipped">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 5. Customers & Inquiries */}
      {activeTab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white border border-black/8 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/8 pb-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold">
                  Registered Customers ({mergedCustomers.length})
                </h2>
                <p className="text-xs text-neutral-500">
                  Every email & Google registered user account across your store.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="w-full pl-9 pr-3 py-2 bg-[#FAF9F6] border border-black/15 text-xs focus:outline-none focus:border-[#B8860B]"
                />
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">
                {mergedCustomers.length === 0
                  ? 'No registered customers yet. New sign-ups will appear here immediately.'
                  : 'No matching customers found.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] border-b border-black/8 text-xs uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Account Type</th>
                      <th className="p-3 text-right">Orders & Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8">
                    {filteredCustomers.map((c) => {
                      const customerOrders = mergedOrders.filter(
                        (o) =>
                          o.customerEmail?.toLowerCase() === c.email.toLowerCase() ||
                          o.userId === c.uid
                      );
                      const spent = customerOrders.reduce((s, o) => s + o.totalEtb, 0);
                      return (
                        <tr key={c.uid || c.email} className="hover:bg-[#FAF9F6]">
                          <td className="p-3">
                            <p className="font-medium text-[#0A0A0A]">{c.displayName}</p>
                            <p className="text-xs text-neutral-500">{c.email}</p>
                            {(c.city || c.address) && (
                              <p className="text-[11px] text-neutral-500 mt-0.5">
                                {[c.address, c.subCity, c.city].filter(Boolean).join(', ')}
                              </p>
                            )}
                            {c.createdAt && (
                              <p className="text-[11px] text-neutral-400 mt-0.5">
                                Joined {formatShortDate(c.createdAt)}
                              </p>
                            )}
                          </td>
                          <td className="p-3 text-xs font-mono text-neutral-700">
                            {c.phone ? (
                              <a
                                href={`tel:${c.phone}`}
                                className="inline-flex items-center gap-1 hover:text-[#B8860B]"
                              >
                                <Phone className="w-3 h-3 text-[#B8860B]" />
                                <span>{c.phone}</span>
                              </a>
                            ) : (
                              <span className="text-neutral-400">—</span>
                            )}
                          </td>
                          <td className="p-3 text-xs">
                            <span className="uppercase tracking-wider text-[#B8860B] font-semibold block">
                              {c.role}
                            </span>
                            <span className="text-[11px] text-neutral-500">
                              {c.provider === 'firebase' ? 'Google Account' : 'Email / Password'}
                            </span>
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            <p className="text-xs font-semibold text-[#0A0A0A]">
                              {customerOrders.length} {customerOrders.length === 1 ? 'order' : 'orders'}
                            </p>
                            <p className="text-xs text-neutral-500">{formatEtb(spent)}</p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-black/8 p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold">
              Client Inquiries ({mergedInquiries.length})
            </h2>
            {mergedInquiries.length === 0 ? (
              <p className="text-sm text-neutral-500">Contact form submissions appear here.</p>
            ) : (
              <div className="divide-y divide-black/8">
                {mergedInquiries.map((inq) => (
                  <div key={inq.id} className="py-3 space-y-1 text-sm">
                    <p className="font-medium">{inq.subject}</p>
                    <p className="text-xs text-neutral-600">{inq.message}</p>
                    <p className="text-xs text-neutral-400">
                      {inq.name} · {inq.email}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Coupons */}
      {activeTab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const code = couponCode.trim().toUpperCase();
              if (!code) return;
              await onSaveCoupon(
                {
                  id: code,
                  code,
                  discountPercent: Math.min(90, Math.max(1, Number(couponPercent) || 10)),
                  minOrderEtb: Math.max(0, Number(couponMin) || 0),
                  active: true,
                  description: couponDesc.trim(),
                },
                true
              );
              setCouponCode('');
              setCouponDesc('');
            }}
            className="lg:col-span-4 bg-white border border-black/8 p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl font-semibold">Create Promo Code</h2>
            <input
              type="text"
              required
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Code (e.g. ENKUTATASH20)"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm font-mono uppercase"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min={1}
                max={90}
                value={couponPercent}
                onChange={(e) => setCouponPercent(e.target.value)}
                placeholder="% Off"
                className="px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm tabular-nums"
              />
              <input
                type="number"
                required
                min={0}
                value={couponMin}
                onChange={(e) => setCouponMin(e.target.value)}
                placeholder="Min ETB"
                className="px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm tabular-nums"
              />
            </div>
            <input
              type="text"
              value={couponDesc}
              onChange={(e) => setCouponDesc(e.target.value)}
              placeholder="Description"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
            >
              Add Coupon
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-black/8 divide-y divide-black/8">
            {coupons.map((cp) => (
              <div key={cp.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono font-semibold text-[#0A0A0A]">
                    {cp.code} — {cp.discountPercent}% OFF
                  </p>
                  <p className="text-xs text-neutral-500">
                    Min order {formatEtb(cp.minOrderEtb)} {cp.description ? `· ${cp.description}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void onSaveCoupon({ ...cp, active: !cp.active }, false)}
                    className="text-xs px-3 py-1 border border-black/15 cursor-pointer"
                  >
                    {cp.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteCoupon(cp.id)}
                    aria-label={`Delete ${cp.code}`}
                    className="text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
