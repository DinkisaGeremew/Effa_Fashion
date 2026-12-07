import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FolderPlus,
  ImagePlus,
  Layers,
  Lock,
  PackageCheck,
  Plus,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { Category, Coupon, Inquiry, Order, OrderStatus, Product, UserProfile } from '../types';
import { formatEtb, formatShortDate, slugify } from '../lib/format';

interface AdminDashboardProps {
  user: UserProfile | null;
  products: Product[];
  categories: Category[];
  orders: Order[];
  coupons: Coupon[];
  customers: UserProfile[];
  inquiries: Inquiry[];
  onGoogleSignIn: () => Promise<void>;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSaveCategory: (cat: Category, isNew: boolean) => Promise<void>;
  onDeleteCategory: (catId: string) => Promise<void>;
  onUpdateOrderStatus: (orderNumber: string, orderStatus: OrderStatus, trackingNote: string) => Promise<void>;
  onSaveCoupon: (coupon: Coupon, isNew: boolean) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
}

type AdminTab = 'analytics' | 'products' | 'categories' | 'orders' | 'customers' | 'coupons';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  products,
  categories,
  orders,
  coupons,
  customers,
  inquiries,
  onGoogleSignIn,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onUpdateOrderStatus,
  onSaveCoupon,
  onDeleteCoupon,
}) => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeStatus, setPasscodeStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  // Product editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState(categories[0]?.name || 'Dresses & Kemis');
  const [pPrice, setPPrice] = useState('14500');
  const [pStock, setPStock] = useState('12');
  const [pSku, setPSku] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pSizes, setPSizes] = useState('XS, S, M, L');
  const [pColors, setPColors] = useState('Obsidian Black, Warm Ivory');
  const [pImages, setPImages] = useState<string[]>(['/src/assets/images/product_shemma_coat_1796629502574.jpg']);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [pFeatured, setPFeatured] = useState(true);
  const [pNewArrival, setPNewArrival] = useState(true);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [productMsg, setProductMsg] = useState('');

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
    fetch('/api/auth/admin/status')
      .then((r) => r.json())
      .then((d: { envConfigured: boolean; claimed: boolean }) => setPasscodeStatus(d))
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
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Admin verification failed.');
      }
      setAdminToken(data.token);
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const analytics = useMemo(() => {
    const totalRevenue = orders.reduce((s, o) => s + (o.orderStatus === 'cancelled' ? 0 : o.totalEtb), 0);
    const totalUnitsStock = products.reduce((s, p) => s + p.stock, 0);
    const lowStock = products.filter((p) => p.stock <= 5);
    const avgOrder = orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0;

    const methodCounts: Record<string, number> = {
      chapa: 0,
      telebirr: 0,
      cbe_birr: 0,
      cod: 0,
    };
    orders.forEach((o) => {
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
  }, [orders, products]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.slice(0, 6 - pImages.length).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPImages((prev) => (prev.length < 6 ? [...prev, reader.result as string] : prev));
        }
      };
      reader.readAsDataURL(file);
    });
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
    setPCategory(categories[0]?.name || 'Dresses & Kemis');
    setPPrice('14500');
    setPStock('12');
    setPSku('');
    setPDescription('');
    setPSizes('XS, S, M, L');
    setPColors('Obsidian Black, Warm Ivory');
    setPImages(['/src/assets/images/product_shemma_coat_1796629502574.jpg']);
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
    setActiveTab('products');
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductMsg('');
    const id = editingId || `effa-${slugify(pName)}-${Date.now().toString().slice(-4)}`;
    const product: Product = {
      id,
      name: pName.trim(),
      slug: slugify(pName),
      category: pCategory,
      priceEtb: Math.max(0, Number(pPrice) || 0),
      description: pDescription.trim(),
      images: pImages.length > 0 ? pImages : ['/src/assets/images/product_shemma_coat_1796629502574.jpg'],
      sizes: pSizes.split(',').map((s) => s.trim()).filter(Boolean),
      colors: pColors.split(',').map((c) => c.trim()).filter(Boolean),
      sku: pSku.trim() || `EFFA-${Date.now().toString().slice(-4)}`,
      stock: Math.max(0, Math.floor(Number(pStock) || 0)),
      featured: pFeatured,
      newArrival: pNewArrival,
      bestSeller: pBestSeller,
      ratingAvg: 5.0,
      reviewCount: 0,
    };
    await onSaveProduct(product, !editingId);
    setProductMsg(editingId ? 'Product updated.' : 'Product added to catalog.');
    resetProductForm();
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white border border-black/10 p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
              <Lock className="w-4 h-4" />
              <span>Restricted Access</span>
            </div>
            <h1 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
              Effa Fashion Admin Console
            </h1>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Sign in with the store owner Google account or use the server-verified administrator passcode.
            </p>
          </div>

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
              {passcodeStatus && !passcodeStatus.claimed ? 'Claim Admin Access' : 'Unlock Admin Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'products', label: 'Products & Inventory', icon: Layers },
    { id: 'categories', label: 'Categories', icon: FolderPlus },
    { id: 'orders', label: 'Orders', icon: PackageCheck },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Tag },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-black/8 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
            Store Operations
          </p>
          <h1 className="font-serif text-4xl font-semibold text-[#0A0A0A] mt-1">
            Effa Fashion Admin Dashboard
          </h1>
        </div>
        <p className="text-xs text-neutral-500">
          Currency: <span className="font-mono font-semibold text-[#0A0A0A]">ETB</span> · Authenticated
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                  : 'bg-white text-neutral-700 border-black/12 hover:border-[#B8860B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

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
                {orders.length}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Average Order Value</p>
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0A0A0A]">
                {formatEtb(analytics.avgOrder)}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-6 space-y-1">
              <p className="text-xs text-neutral-500">Atelier Units in Stock</p>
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
              placeholder="Sizes (comma separated: XS, S, M, L)"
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

            {productMsg && <p className="text-xs text-emerald-800">{productMsg}</p>}

            <button
              type="submit"
              className="w-full py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
            >
              {editingId ? 'Save Changes' : 'Create Product'}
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
              placeholder="Category Name (e.g. Bridal Couture)"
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

      {/* 4. Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white border border-black/8 overflow-x-auto">
          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              No customer orders have been placed yet. Complete a test checkout to manage fulfillment here.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] border-b border-black/8 text-xs uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="p-4">Order #</th>
                  <th className="p-4">Client</th>
                  <th className="p-4">Payment</th>
                  <th className="p-4">Total</th>
                  <th className="p-4">Fulfillment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/8">
                {orders.map((ord) => (
                  <tr key={ord.orderNumber}>
                    <td className="p-4 font-mono text-xs font-semibold">
                      #{ord.orderNumber}
                      <span className="block text-neutral-400 font-sans font-normal mt-0.5">
                        {formatShortDate(ord.createdAt)}
                      </span>
                    </td>
                    <td className="p-4">
                      <p className="font-medium text-[#0A0A0A]">{ord.customerName}</p>
                      <p className="text-xs text-neutral-500">{ord.city} · {ord.customerPhone}</p>
                    </td>
                    <td className="p-4 text-xs uppercase">
                      {ord.paymentMethod.replace('_', ' ')} ·{' '}
                      <span className="text-[#B8860B] font-semibold">
                        {ord.paymentStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-4 tabular-nums font-semibold">{formatEtb(ord.totalEtb)}</td>
                    <td className="p-4">
                      <select
                        value={ord.orderStatus}
                        onChange={(e) =>
                          void onUpdateOrderStatus(
                            ord.orderNumber,
                            e.target.value as OrderStatus,
                            `Updated to ${e.target.value} by Bole Atelier.`
                          )
                        }
                        className="px-3 py-1.5 bg-[#FAF9F6] border border-black/15 text-xs font-medium cursor-pointer"
                      >
                        <option value="processing">Processing</option>
                        <option value="tailoring">Atelier Tailoring</option>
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white border border-black/8 p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold">Registered Customers ({customers.length})</h2>
            {customers.length === 0 ? (
              <p className="text-sm text-neutral-500">Signed-in customer profiles appear here.</p>
            ) : (
              <div className="divide-y divide-black/8">
                {customers.map((c) => (
                  <div key={c.uid} className="py-3 flex justify-between text-sm">
                    <div>
                      <p className="font-medium">{c.displayName}</p>
                      <p className="text-xs text-neutral-500">{c.email}</p>
                    </div>
                    <span className="text-xs uppercase text-[#B8860B]">{c.role}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-black/8 p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold">Client Inquiries ({inquiries.length})</h2>
            {inquiries.length === 0 ? (
              <p className="text-sm text-neutral-500">Contact form submissions appear here.</p>
            ) : (
              <div className="divide-y divide-black/8">
                {inquiries.map((inq) => (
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
  );
};
