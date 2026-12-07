import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
} from './data/catalog';
import {
  AppRoute,
  CartItem,
  Category,
  Coupon,
  Inquiry,
  Order,
  OrderStatus,
  Product,
  Review,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { HomePage } from './components/HomePage';
import { ShopPage } from './components/ShopPage';
import { ProductDetailPage } from './components/ProductDetailPage';
import { CheckoutPage } from './components/CheckoutPage';
import { AboutPage } from './components/AboutPage';
import { ContactPage } from './components/ContactPage';
import { AccountPage } from './components/AccountPage';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product>(INITIAL_PRODUCTS[0]);
  const [cartOpen, setCartOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [reviews, setReviews] = useState<Review[]>(INITIAL_REVIEWS);
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [, setJwtToken] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 2600);
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Load public catalog (products, categories, reviews) from Firestore
  const loadPublicCatalog = useCallback(async () => {
    try {
      const [prodSnap, catSnap, revSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(50))),
        getDocs(query(collection(db, 'categories'), limit(25))),
        getDocs(query(collection(db, 'reviews'), limit(50))),
      ]);

      if (!prodSnap.empty) {
        const loadedProds = prodSnap.docs.map((d) => ({
          ...(d.data() as Product),
          id: d.id,
        }));
        setProducts(loadedProds);
      }
      if (!catSnap.empty) {
        const loadedCats = catSnap.docs.map((d) => ({
          ...(d.data() as Category),
          id: d.id,
        }));
        setCategories(loadedCats);
      }
      if (!revSnap.empty) {
        const loadedRevs = revSnap.docs.map((d) => ({
          ...(d.data() as Review),
          id: d.id,
        }));
        setReviews((prev) => {
          const seen = new Set(loadedRevs.map((r) => r.id));
          return [...loadedRevs, ...prev.filter((r) => !seen.has(r.id))];
        });
      }
    } catch {
      // Keep curated fallback catalog visible if network/rules block initial read
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  // Seed initial catalog into Firestore once when the Admin signs in and collections are empty
  const ensureCatalogSeededByAdmin = useCallback(async () => {
    try {
      const existingSnap = await getDocs(query(collection(db, 'products'), limit(1)));
      if (existingSnap.empty) {
        for (const cat of INITIAL_CATEGORIES) {
          await setDoc(doc(db, 'categories', cat.id), {
            name: cat.name,
            slug: cat.slug,
            description: cat.description || '',
            sortOrder: cat.sortOrder,
            active: cat.active,
          });
        }
        for (const prod of INITIAL_PRODUCTS) {
          await setDoc(doc(db, 'products', prod.id), {
            name: prod.name,
            slug: prod.slug,
            category: prod.category,
            collectionTag: prod.collectionTag || '',
            priceEtb: prod.priceEtb,
            ...(prod.compareAtEtb ? { compareAtEtb: prod.compareAtEtb } : {}),
            description: prod.description,
            fabricDetails: prod.fabricDetails || '',
            images: prod.images,
            sizes: prod.sizes,
            colors: prod.colors,
            sku: prod.sku,
            stock: prod.stock,
            featured: prod.featured,
            newArrival: prod.newArrival,
            bestSeller: prod.bestSeller,
            ratingAvg: prod.ratingAvg,
            reviewCount: prod.reviewCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const cp of INITIAL_COUPONS) {
          await setDoc(doc(db, 'coupons', cp.id), {
            code: cp.code,
            discountPercent: cp.discountPercent,
            minOrderEtb: cp.minOrderEtb,
            active: cp.active,
            description: cp.description || '',
            createdAt: serverTimestamp(),
          });
        }
        await loadPublicCatalog();
      }
    } catch (err) {
      console.error('Admin catalog sync note:', err);
    }
  }, [loadPublicCatalog]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) return;
      const email = fbUser.email || '';
      const isAdmin =
        email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified;

      const profile: UserProfile = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || email.split('@')[0] || 'Effa Client',
        email,
        role: isAdmin ? 'admin' : 'customer',
        provider: 'firebase',
      };
      setUser(profile);

      // Ensure user profile exists in Firestore (verified email required by rules)
      if (fbUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', fbUser.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: fbUser.uid,
              displayName: profile.displayName,
              email,
              role: 'customer',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          // Load user's wishlist
          const wishSnap = await getDocs(
            query(collection(db, 'users', fbUser.uid, 'wishlist'), limit(50))
          );
          if (!wishSnap.empty) {
            setWishlistIds(wishSnap.docs.map((d) => d.id));
          }

          // Load orders (admin sees all, customer sees own)
          if (isAdmin) {
            await ensureCatalogSeededByAdmin();
            const [allOrdersSnap, usersSnap, couponsSnap, inqSnap] = await Promise.all([
              getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))),
              getDocs(query(collection(db, 'users'), limit(50))),
              getDocs(query(collection(db, 'coupons'), limit(30))),
              getDocs(query(collection(db, 'inquiries'), limit(50))),
            ]);
            setOrders(
              allOrdersSnap.docs.map((d) => ({
                ...(d.data() as Order),
                id: d.id,
              }))
            );
            setCustomers(
              usersSnap.docs.map((d) => ({
                ...(d.data() as UserProfile),
                uid: d.id,
                provider: 'firebase',
              }))
            );
            if (!couponsSnap.empty) {
              setCoupons(
                couponsSnap.docs.map((d) => ({
                  ...(d.data() as Coupon),
                  id: d.id,
                }))
              );
            }
            setInquiries(
              inqSnap.docs.map((d) => ({
                ...(d.data() as Inquiry),
                id: d.id,
              }))
            );
          } else {
            const myOrdersSnap = await getDocs(
              query(
                collection(db, 'orders'),
                where('userId', '==', fbUser.uid),
                limit(50)
              )
            );
            setOrders(
              myOrdersSnap.docs.map((d) => ({
                ...(d.data() as Order),
                id: d.id,
              }))
            );
          }
        } catch (err) {
          console.error('Profile/orders sync error:', err);
        }
      }
    });
    return () => unsub();
  }, [ensureCatalogSeededByAdmin]);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      showToast('Signed in to Effa Fashion');
    } catch (err) {
      console.error('Google Sign-In error:', err);
      showToast('Sign-in popup was closed or blocked.');
    }
  };

  const handleJwtLogin = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as {
      token?: string;
      user?: { id: string; name: string; email: string; phone: string; role: 'customer' | 'admin' };
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Login failed.');
    }
    setJwtToken(data.token);
    setUser({
      uid: data.user.id,
      displayName: data.user.name,
      email: data.user.email,
      phone: data.user.phone,
      role: data.user.role,
      provider: 'jwt',
    });
    showToast(`Welcome back, ${data.user.name}`);
  };

  const handleJwtRegister = async (
    name: string,
    email: string,
    password: string,
    phone: string
  ) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone }),
    });
    const data = (await res.json()) as {
      token?: string;
      user?: { id: string; name: string; email: string; phone: string; role: 'customer' | 'admin' };
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Registration failed.');
    }
    setJwtToken(data.token);
    setUser({
      uid: data.user.id,
      displayName: data.user.name,
      email: data.user.email,
      phone: data.user.phone,
      role: data.user.role,
      provider: 'jwt',
    });
    showToast(`Account created for ${data.user.name}`);
  };

  const handleSignOut = async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setJwtToken(null);
    setUser(null);
    setOrders([]);
    showToast('Signed out');
  };

  const handleAddToCart = (
    product: Product,
    size: string,
    color: string,
    quantity: number
  ) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.size === size && i.color === color
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
        return next;
      }
      return [...prev, { product, size, color, quantity }];
    });
    setCartOpen(true);
  };

  const handleQuickAdd = (product: Product) => {
    handleAddToCart(
      product,
      product.sizes[0] || 'M',
      product.colors[0] || 'Obsidian',
      1
    );
  };

  const handleUpdateQty = (
    productId: string,
    size: string,
    color: string,
    delta: number
  ) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId && item.size === size && item.color === color
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, size: string, color: string) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(item.product.id === productId && item.size === size && item.color === color)
      )
    );
  };

  const handleToggleWishlist = async (productId: string) => {
    const exists = wishlistIds.includes(productId);
    setWishlistIds((prev) =>
      exists ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
    showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');

    if (auth.currentUser && auth.currentUser.emailVerified) {
      const path = `users/${auth.currentUser.uid}/wishlist/${productId}`;
      try {
        if (exists) {
          await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'wishlist', productId));
        } else {
          await setDoc(doc(db, 'users', auth.currentUser.uid, 'wishlist', productId), {
            productId,
            addedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, exists ? OperationType.DELETE : OperationType.CREATE, path);
      }
    }
  };

  const handleVerifyCouponCode = async (code: string): Promise<Coupon | null> => {
    const local = coupons.find((c) => c.code.toUpperCase() === code.toUpperCase());
    if (local) return local;
    try {
      const snap = await getDoc(doc(db, 'coupons', code.toUpperCase()));
      if (snap.exists()) {
        return { ...(snap.data() as Coupon), id: snap.id };
      }
    } catch {
      // ignore if missing
    }
    return null;
  };

  const handleOrderCreated = async (order: Order) => {
    // Sync to Express server for tracking + email notification
    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });

    // Update local state + inventory count
    setOrders((prev) => [order, ...prev]);
    setProducts((prev) =>
      prev.map((p) => {
        const orderedQty = order.items
          .filter((i) => i.productId === p.id)
          .reduce((s, i) => s + i.quantity, 0);
        return orderedQty > 0 ? { ...p, stock: Math.max(0, p.stock - orderedQty) } : p;
      })
    );

    if (auth.currentUser && auth.currentUser.emailVerified) {
      const orderId = order.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '-');
      const path = `orders/${orderId}`;
      try {
        await setDoc(doc(db, 'orders', orderId), {
          orderNumber: order.orderNumber,
          userId: auth.currentUser.uid,
          customerName: order.customerName,
          customerEmail: order.customerEmail,
          customerPhone: order.customerPhone,
          shippingAddress: order.shippingAddress,
          city: order.city,
          subCity: order.subCity || '',
          items: order.items,
          subtotalEtb: order.subtotalEtb,
          discountEtb: order.discountEtb,
          shippingEtb: order.shippingEtb,
          totalEtb: order.totalEtb,
          ...(order.couponCode ? { couponCode: order.couponCode } : {}),
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          orderStatus: 'processing',
          txRef: order.txRef || '',
          trackingNote: order.trackingNote || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }
  };

  const handleSubmitReview = async (payload: {
    productId: string;
    rating: number;
    title: string;
    comment: string;
  }) => {
    const newReview: Review = {
      id: `rev-${Date.now()}`,
      productId: payload.productId,
      userId: user?.uid || 'guest',
      authorName: user?.displayName || 'Effa Client',
      rating: payload.rating,
      title: payload.title,
      comment: payload.comment,
      createdAt: new Date().toISOString(),
    };
    setReviews((prev) => [newReview, ...prev]);

    if (auth.currentUser && auth.currentUser.emailVerified) {
      const revId = newReview.id;
      try {
        await setDoc(doc(db, 'reviews', revId), {
          productId: payload.productId,
          userId: auth.currentUser.uid,
          authorName: newReview.authorName,
          rating: payload.rating,
          title: payload.title,
          comment: payload.comment,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
      }
    }
  };

  const handleSubmitInquiry = async (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { id?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send inquiry.');
    }

    const inq: Inquiry = {
      id: data.id || `inq-${Date.now()}`,
      userId: user?.uid || 'guest',
      name: payload.name,
      email: payload.email,
      subject: payload.subject,
      message: payload.message,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    setInquiries((prev) => [inq, ...prev]);

    if (auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await setDoc(doc(db, 'inquiries', inq.id), {
          userId: auth.currentUser.uid,
          name: payload.name,
          email: payload.email,
          subject: payload.subject,
          message: payload.message,
          status: 'new',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inquiries/${inq.id}`);
      }
    }
  };

  // Admin handlers
  const handleSaveProduct = async (product: Product, isNew: boolean) => {
    setProducts((prev) =>
      isNew ? [product, ...prev] : prev.map((p) => (p.id === product.id ? product : p))
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      const ref = doc(db, 'products', product.id);
      try {
        if (isNew) {
          await setDoc(ref, {
            name: product.name,
            slug: product.slug,
            category: product.category,
            priceEtb: product.priceEtb,
            description: product.description,
            images: product.images,
            sizes: product.sizes,
            colors: product.colors,
            sku: product.sku,
            stock: product.stock,
            featured: product.featured,
            newArrival: product.newArrival,
            bestSeller: product.bestSeller,
            ratingAvg: product.ratingAvg,
            reviewCount: product.reviewCount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            name: product.name,
            slug: product.slug,
            category: product.category,
            priceEtb: product.priceEtb,
            description: product.description,
            images: product.images,
            sizes: product.sizes,
            colors: product.colors,
            sku: product.sku,
            stock: product.stock,
            featured: product.featured,
            newArrival: product.newArrival,
            bestSeller: product.bestSeller,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isNew ? OperationType.CREATE : OperationType.UPDATE,
          `products/${product.id}`
        );
      }
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'products', productId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
      }
    }
  };

  const handleSaveCategory = async (cat: Category, isNew: boolean) => {
    setCategories((prev) =>
      isNew ? [...prev, cat] : prev.map((c) => (c.id === cat.id ? cat : c))
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await setDoc(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description || '',
          sortOrder: cat.sortOrder,
          active: cat.active,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `categories/${cat.id}`);
      }
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'categories', catId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `categories/${catId}`);
      }
    }
  };

  const handleUpdateOrderStatus = async (
    orderNumber: string,
    orderStatus: OrderStatus,
    trackingNote: string
  ) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.orderNumber === orderNumber
          ? { ...o, orderStatus, trackingNote, updatedAt: new Date().toISOString() }
          : o
      )
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      const orderId = orderNumber.replace(/[^a-zA-Z0-9_-]/g, '-');
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          orderStatus,
          trackingNote,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
  };

  const handleSaveCoupon = async (coupon: Coupon, isNew: boolean) => {
    setCoupons((prev) =>
      isNew ? [...prev, coupon] : prev.map((c) => (c.id === coupon.id ? coupon : c))
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      const ref = doc(db, 'coupons', coupon.id);
      try {
        if (isNew) {
          await setDoc(ref, {
            code: coupon.code,
            discountPercent: coupon.discountPercent,
            minOrderEtb: coupon.minOrderEtb,
            active: coupon.active,
            description: coupon.description || '',
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            code: coupon.code,
            discountPercent: coupon.discountPercent,
            minOrderEtb: coupon.minOrderEtb,
            active: coupon.active,
            description: coupon.description || '',
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isNew ? OperationType.CREATE : OperationType.UPDATE,
          `coupons/${coupon.id}`
        );
      }
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'coupons', couponId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `coupons/${couponId}`);
      }
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#0A0A0A]">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Navbar
          currentRoute={route}
          onNavigate={setRoute}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />

        <main className="flex-1">
          {route === 'home' && (
            <HomePage
              products={products}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={(p) => {
                setSelectedProduct(p);
                setRoute('product');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickAdd={handleQuickAdd}
              onNavigate={setRoute}
            />
          )}

          {route === 'shop' && (
            <ShopPage
              products={products}
              categories={categories}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={(p) => {
                setSelectedProduct(p);
                setRoute('product');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickAdd={handleQuickAdd}
            />
          )}

          {route === 'product' && (
            <ProductDetailPage
              product={selectedProduct}
              allProducts={products}
              reviews={reviews}
              wishlistIds={wishlistIds}
              user={user}
              onBackToShop={() => setRoute('shop')}
              onAddToCart={handleAddToCart}
              onToggleWishlist={handleToggleWishlist}
              onSelectProduct={(p) => {
                setSelectedProduct(p);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickAdd={handleQuickAdd}
              onSubmitReview={handleSubmitReview}
              onRequireSignIn={() => setRoute('account')}
            />
          )}

          {route === 'checkout' && (
            <CheckoutPage
              items={cart}
              coupons={coupons}
              user={user}
              onOrderCreated={handleOrderCreated}
              onClearCart={() => setCart([])}
              onNavigate={setRoute}
              onVerifyCouponCode={handleVerifyCouponCode}
            />
          )}

          {route === 'about' && <AboutPage onNavigate={setRoute} />}

          {route === 'contact' && (
            <ContactPage user={user} onSubmitInquiry={handleSubmitInquiry} />
          )}

          {route === 'account' && (
            <AccountPage
              user={user}
              products={products}
              wishlistIds={wishlistIds}
              orders={orders}
              onGoogleSignIn={handleGoogleSignIn}
              onJwtLogin={handleJwtLogin}
              onJwtRegister={handleJwtRegister}
              onSignOut={handleSignOut}
              onSelectProduct={(p) => {
                setSelectedProduct(p);
                setRoute('product');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onToggleWishlist={handleToggleWishlist}
              onQuickAdd={handleQuickAdd}
              onNavigate={setRoute}
            />
          )}

          {route === 'admin' && (
            <AdminDashboard
              user={user}
              products={products}
              categories={categories}
              orders={orders}
              coupons={coupons}
              customers={customers}
              inquiries={inquiries}
              onGoogleSignIn={handleGoogleSignIn}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={handleDeleteCategory}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onSaveCoupon={handleSaveCoupon}
              onDeleteCoupon={handleDeleteCoupon}
            />
          )}
        </main>

        <Footer onNavigate={setRoute} />

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cart}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveCartItem}
          onCheckout={() => setRoute('checkout')}
          onBrowseShop={() => setRoute('shop')}
        />

        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 bg-[#0A0A0A] text-[#FAF9F6] border border-[#C9A44C]/50 px-5 py-3 text-xs font-medium shadow-xl"
          >
            {toastMsg}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
