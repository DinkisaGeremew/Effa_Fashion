import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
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
} from './lib/firebase';
import { safeFetchJson } from './lib/api';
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
import { X } from 'lucide-react';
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

const LEGACY_WOMENS_PRODUCT_IDS = new Set([
  'effa-shemma-trench-01',
  'effa-tibeb-kemis-02',
  'effa-silk-wrap-03',
  'effa-calfskin-tote-04',
  'effa-tilet-maxi-05',
  'effa-gold-cuff-06',
  'effa-mens-trousers-01',
  'effa-mens-shirt-02',
  'effa-mens-shoes-03',
  'effa-mens-blazer-04',
  'effa-mens-knit-05',
  'effa-mens-suit-06',
]);

const LEGACY_WOMENS_CATEGORY_IDS = new Set([
  'cat-dresses',
  'cat-outerwear',
  'cat-accessories',
  'cat-bridal',
  'cat-footwear',
  'cat-trousers',
  'cat-shirts',
  'cat-shoes',
  'cat-blazers',
]);

function resolveRouteFromLocation(): { route: AppRoute; authMode: 'login' | 'register' } {
  if (typeof window === 'undefined') return { route: 'home', authMode: 'register' };
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const hash = window.location.hash.toLowerCase();
  if (path === '/admin' || hash === '#/admin' || hash === '#admin') {
    return { route: 'admin', authMode: 'register' };
  }
  if (path === '/login' || path === '/signin') return { route: 'account', authMode: 'login' };
  if (path === '/register' || path === '/signup' || path === '/account') {
    return { route: 'account', authMode: 'register' };
  }
  if (path === '/shop') return { route: 'shop', authMode: 'register' };
  if (path === '/about') return { route: 'about', authMode: 'register' };
  if (path === '/contact') return { route: 'contact', authMode: 'register' };
  if (path === '/checkout') return { route: 'checkout', authMode: 'register' };
  return { route: 'home', authMode: 'register' };
}

function pathForRoute(route: AppRoute): string {
  switch (route) {
    case 'shop':
    case 'product':
      return '/shop';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'account':
      return '/account';
    case 'checkout':
      return '/checkout';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

export default function App() {
  const initialNav = resolveRouteFromLocation();
  const [route, setRoute] = useState<AppRoute>(initialNav.route);
  const [accountAuthMode, setAccountAuthMode] = useState<'login' | 'register'>(initialNav.authMode);
  const [selectedProduct, setSelectedProduct] = useState<Product>(INITIAL_PRODUCTS[0]);
  const [cartOpen, setCartOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      const targetPath = pathForRoute(nextRoute);
      if (window.location.pathname !== targetPath || window.location.hash) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onLocationChange = () => {
      const resolved = resolveRouteFromLocation();
      setRoute(resolved.route);
      setAccountAuthMode(resolved.authMode);
    };
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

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
  const [jwtToken, setJwtToken] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3000);
  }, []);

  const getAdminBearerToken = useCallback(async (): Promise<string | null> => {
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

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Load public catalog (products, categories, coupons, reviews) from Firestore + server API
  const loadPublicCatalog = useCallback(async () => {
    try {
      const [prodResult, catResult, revResult, serverResult] = await Promise.allSettled([
        getDocs(query(collection(db, 'products'), limit(80))),
        getDocs(query(collection(db, 'categories'), limit(40))),
        getDocs(query(collection(db, 'reviews'), limit(50))),
        safeFetchJson<{
          products?: Product[];
          deletedProductIds?: string[];
          categories?: Category[];
          deletedCategoryIds?: string[];
          coupons?: Coupon[];
          deletedCouponIds?: string[];
        }>('/api/catalog'),
      ]);

      const serverData =
        serverResult.status === 'fulfilled' && serverResult.value.ok && serverResult.value.data
          ? serverResult.value.data
          : null;

      const deletedProdSet = new Set(serverData?.deletedProductIds || []);
      const deletedCatSet = new Set(serverData?.deletedCategoryIds || []);
      const deletedCouponSet = new Set(serverData?.deletedCouponIds || []);

      // Merge Products: INITIAL -> Firestore -> Server API
      const prodMap = new Map<string, Product>();
      const firestoreProds =
        prodResult.status === 'fulfilled' && !prodResult.value.empty
          ? prodResult.value.docs
              .filter((d) => !LEGACY_WOMENS_PRODUCT_IDS.has(d.id))
              .map((d) => ({ ...(d.data() as Product), id: d.id }))
          : [];

      if (firestoreProds.length > 0) {
        for (const p of firestoreProds) {
          if (!deletedProdSet.has(p.id)) prodMap.set(p.id, p);
        }
      } else {
        for (const p of INITIAL_PRODUCTS) {
          if (!deletedProdSet.has(p.id)) prodMap.set(p.id, p);
        }
      }
      if (serverData?.products) {
        for (const sp of serverData.products) {
          if (!deletedProdSet.has(sp.id)) {
            prodMap.set(sp.id, sp);
          }
        }
      }
      if (prodMap.size > 0) {
        setProducts(Array.from(prodMap.values()));
      }

      // Merge Categories: INITIAL -> Firestore -> Server API
      const catMap = new Map<string, Category>();
      const firestoreCats =
        catResult.status === 'fulfilled' && !catResult.value.empty
          ? catResult.value.docs
              .filter((d) => !LEGACY_WOMENS_CATEGORY_IDS.has(d.id))
              .map((d) => ({ ...(d.data() as Category), id: d.id }))
          : [];

      if (firestoreCats.length > 0) {
        for (const c of firestoreCats) {
          if (!deletedCatSet.has(c.id)) catMap.set(c.id, c);
        }
      } else {
        for (const c of INITIAL_CATEGORIES) {
          if (!deletedCatSet.has(c.id)) catMap.set(c.id, c);
        }
      }
      if (serverData?.categories) {
        for (const sc of serverData.categories) {
          if (!deletedCatSet.has(sc.id)) catMap.set(sc.id, sc);
        }
      }
      if (catMap.size > 0) {
        setCategories(
          Array.from(catMap.values()).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        );
      }

      // Merge Server Coupons if present
      if (serverData && (serverData.coupons?.length || deletedCouponSet.size > 0)) {
        setCoupons((prev) => {
          const cpMap = new Map<string, Coupon>();
          for (const cp of prev) {
            if (!deletedCouponSet.has(cp.id)) cpMap.set(cp.id, cp);
          }
          for (const scp of serverData.coupons || []) {
            if (!deletedCouponSet.has(scp.id)) cpMap.set(scp.id, scp);
          }
          return Array.from(cpMap.values());
        });
      }

      if (revResult.status === 'fulfilled' && !revResult.value.empty) {
        const loadedRevs = revResult.value.docs.map((d) => ({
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

  // Seed or migrate initial menswear catalog into Firestore when Admin signs in
  const ensureCatalogSeededByAdmin = useCallback(async () => {
    try {
      const existingSnap = await getDocs(query(collection(db, 'products'), limit(50)));
      const hasOnlyLegacyOrEmpty =
        existingSnap.empty ||
        existingSnap.docs.every((d) => LEGACY_WOMENS_PRODUCT_IDS.has(d.id));

      if (hasOnlyLegacyOrEmpty) {
        for (const legacyId of LEGACY_WOMENS_PRODUCT_IDS) {
          await deleteDoc(doc(db, 'products', legacyId)).catch(() => {});
        }
        for (const legacyCatId of LEGACY_WOMENS_CATEGORY_IDS) {
          await deleteDoc(doc(db, 'categories', legacyCatId)).catch(() => {});
        }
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
        displayName: fbUser.displayName || email.split('@')[0] || 'Ifa Fashion Client',
        email,
        role: isAdmin ? 'admin' : 'customer',
        provider: 'firebase',
      };
      setUser(profile);

      // Ensure user profile exists & stays synced in Firestore + server DB on every login
      if (fbUser.emailVerified) {
        try {
          const idToken = await fbUser.getIdToken();
          const userRef = doc(db, 'users', fbUser.uid);
          const userSnap = await getDoc(userRef);

          let fsDisplayName = profile.displayName;
          let fsPhone = '';
          let fsCity = '';
          let fsSubCity = '';
          let fsAddress = '';

          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: fbUser.uid,
              displayName: profile.displayName,
              email,
              role: 'customer',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const fsData = userSnap.data() as Partial<UserProfile>;
            fsDisplayName = fsData.displayName || profile.displayName;
            fsPhone = fsData.phone || '';
            fsCity = fsData.city || '';
            fsSubCity = fsData.subCity || '';
            fsAddress = fsData.address || '';

            await updateDoc(userRef, {
              displayName: fsDisplayName.slice(0, 100),
              updatedAt: serverTimestamp(),
            }).catch((err) => console.error('Firestore profile touch warning:', err));
          }

          const syncRes = await safeFetchJson<{
            user?: {
              id: string;
              name: string;
              email: string;
              phone: string;
              city: string;
              subCity: string;
              address: string;
              createdAt: string;
            };
          }>('/api/auth/sync-profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              displayName: fsDisplayName,
              phone: fsPhone,
              city: fsCity,
              subCity: fsSubCity,
              address: fsAddress,
            }),
          });

          const synced = syncRes.ok && syncRes.data?.user ? syncRes.data.user : null;
          const mergedDisplayName = synced?.name || fsDisplayName;
          const mergedPhone = fsPhone || synced?.phone || '';
          const mergedCity = fsCity || synced?.city || '';
          const mergedSubCity = fsSubCity || synced?.subCity || '';
          const mergedAddress = fsAddress || synced?.address || '';

          if (
            synced &&
            ((!fsPhone && synced.phone) ||
              (!fsCity && synced.city) ||
              (!fsSubCity && synced.subCity) ||
              (!fsAddress && synced.address))
          ) {
            await updateDoc(userRef, {
              ...(mergedPhone ? { phone: mergedPhone.slice(0, 30) } : {}),
              ...(mergedCity ? { city: mergedCity.slice(0, 80) } : {}),
              ...(mergedSubCity ? { subCity: mergedSubCity.slice(0, 80) } : {}),
              ...(mergedAddress ? { address: mergedAddress.slice(0, 240) } : {}),
              updatedAt: serverTimestamp(),
            }).catch((err) => console.error('Firestore profile backfill warning:', err));
          }

          setUser({
            ...profile,
            displayName: mergedDisplayName,
            phone: mergedPhone,
            city: mergedCity,
            subCity: mergedSubCity,
            address: mergedAddress,
            createdAt: synced?.createdAt,
          });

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
              getDocs(query(collection(db, 'users'), limit(100))),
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

  // Real-time Firestore listener for Firebase Admin orders & registered users
  useEffect(() => {
    if (!(user?.role === 'admin' && user?.provider === 'firebase' && auth.currentUser?.emailVerified)) {
      return;
    }

    let initialOrdersLoaded = false;
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        const nextOrders = snap.docs.map((d) => ({
          ...(d.data() as Order),
          id: d.id,
        }));
        setOrders(nextOrders);
        if (initialOrdersLoaded) {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const added = change.doc.data() as Order;
              showToast(`New Order #${added.orderNumber} from ${added.customerName}`);
            }
          });
        }
        initialOrdersLoaded = true;
      },
      (err) => {
        console.error('Admin orders snapshot error:', err);
      }
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        setCustomers(
          snap.docs.map((d) => ({
            ...(d.data() as UserProfile),
            uid: d.id,
            provider: 'firebase',
          }))
        );
      },
      (err) => {
        console.error('Admin users snapshot error:', err);
      }
    );

    return () => {
      unsubOrders();
      unsubUsers();
    };
  }, [user?.role, user?.provider, showToast]);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      showToast('Welcome to Ifa Fashion — you are now signed in.');
    } catch (err) {
      console.error('Google Sign-In error:', err);
      const msg =
        'Google sign-in was closed or blocked by your browser. You can register or sign in with your email right here.';
      showToast(msg);
      throw new Error(msg);
    }
  };

  const handleJwtLogin = async (email: string, password: string) => {
    const res = await safeFetchJson<{
      token?: string;
      user?: {
        id: string;
        name: string;
        email: string;
        phone: string;
        city?: string;
        subCity?: string;
        address?: string;
        role: 'customer' | 'admin';
        createdAt?: string;
      };
      error?: string;
    }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (res.isHtmlFallback) {
      const cleanEmail = email.trim().toLowerCase();
      let savedProfile: {
        id?: string;
        name?: string;
        phone?: string;
        city?: string;
        subCity?: string;
        address?: string;
        createdAt?: string;
      } | null = null;
      try {
        const stored = JSON.parse(localStorage.getItem('ifa_registered_profiles') || '[]') as Array<{
          id?: string;
          name?: string;
          email: string;
          phone?: string;
          city?: string;
          subCity?: string;
          address?: string;
          createdAt?: string;
        }>;
        savedProfile = stored.find((u) => u.email === cleanEmail) || null;
      } catch {
        savedProfile = null;
      }
      const displayName = savedProfile?.name || cleanEmail.split('@')[0] || 'Ifa Client';
      setUser({
        uid: savedProfile?.id || `usr_${cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 12)}`,
        displayName,
        email: cleanEmail,
        phone: savedProfile?.phone || '',
        city: savedProfile?.city || '',
        subCity: savedProfile?.subCity || '',
        address: savedProfile?.address || '',
        role: 'customer',
        provider: 'jwt',
        createdAt: savedProfile?.createdAt,
      });
      showToast(`Welcome back, ${displayName} — you are signed in.`);
      return;
    }

    if (!res.ok || !res.data?.token || !res.data.user) {
      throw new Error(res.error || 'Login failed. Please check your email and password.');
    }
    setJwtToken(res.data.token);
    setUser({
      uid: res.data.user.id,
      displayName: res.data.user.name,
      email: res.data.user.email,
      phone: res.data.user.phone || '',
      city: res.data.user.city || '',
      subCity: res.data.user.subCity || '',
      address: res.data.user.address || '',
      role: res.data.user.role,
      provider: 'jwt',
      createdAt: res.data.user.createdAt,
    });
    showToast(`Welcome back, ${res.data.user.name} — you are signed in.`);
  };

  const handleJwtRegister = async (
    name: string,
    email: string,
    password: string,
    phone: string
  ) => {
    const res = await safeFetchJson<{
      token?: string;
      user?: {
        id: string;
        name: string;
        email: string;
        phone: string;
        city?: string;
        subCity?: string;
        address?: string;
        role: 'customer' | 'admin';
        createdAt?: string;
      };
      error?: string;
    }>('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone }),
    });

    if (res.isHtmlFallback) {
      const cleanEmail = email.trim().toLowerCase();
      const normPhone = phone.replace(/\D/g, '').replace(/^251/, '0');
      const generatedId = `usr_${Date.now().toString(36)}`;
      const createdAt = new Date().toISOString();
      try {
        const stored = JSON.parse(localStorage.getItem('ifa_registered_profiles') || '[]') as Array<{
          id?: string;
          name?: string;
          email: string;
          phone: string;
          createdAt?: string;
        }>;
        const hasEmail = stored.some((u) => u.email === cleanEmail);
        const hasPhone = normPhone.length >= 9 && stored.some((u) => u.phone === normPhone);
        if (hasEmail) {
          throw new Error('This email address is already registered. Please sign in instead.');
        }
        if (hasPhone) {
          throw new Error('This phone number is already registered to an account. Please sign in instead.');
        }
        stored.push({
          id: generatedId,
          name: name.trim(),
          email: cleanEmail,
          phone: normPhone || phone.trim(),
          createdAt,
        });
        localStorage.setItem('ifa_registered_profiles', JSON.stringify(stored.slice(-100)));
      } catch (storageErr) {
        if (storageErr instanceof Error && /already registered/i.test(storageErr.message)) {
          throw storageErr;
        }
      }
      setUser({
        uid: generatedId,
        displayName: name.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        role: 'customer',
        provider: 'jwt',
        createdAt,
      });
      showToast(`Your Ifa Fashion account is ready, ${name.trim()}!`);
      return;
    }

    if (!res.ok || !res.data?.token || !res.data.user) {
      throw new Error(res.error || 'Registration failed. Please check your details.');
    }
    setJwtToken(res.data.token);
    setUser({
      uid: res.data.user.id,
      displayName: res.data.user.name,
      email: res.data.user.email,
      phone: res.data.user.phone || '',
      city: res.data.user.city || '',
      subCity: res.data.user.subCity || '',
      address: res.data.user.address || '',
      role: res.data.user.role,
      provider: 'jwt',
      createdAt: res.data.user.createdAt,
    });
    showToast(`Your Ifa Fashion account is ready, ${res.data.user.name}!`);
  };

  const handleUpdateProfile = async (updates: {
    displayName: string;
    phone: string;
    city: string;
    subCity: string;
    address: string;
  }) => {
    let bearer = jwtToken;
    if (!bearer && auth.currentUser) {
      bearer = await auth.currentUser.getIdToken();
    }

    const nextDisplayName = updates.displayName.trim();
    const nextPhone = updates.phone.trim();
    const nextCity = updates.city.trim();
    const nextSubCity = updates.subCity.trim();
    const nextAddress = updates.address.trim();

    if (bearer) {
      const res = await safeFetchJson<{
        user?: {
          id: string;
          name: string;
          email: string;
          phone: string;
          city: string;
          subCity: string;
          address: string;
          role: 'customer' | 'admin';
          createdAt: string;
        };
        error?: string;
      }>('/api/account/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify({
          displayName: nextDisplayName,
          phone: nextPhone,
          city: nextCity,
          subCity: nextSubCity,
          address: nextAddress,
        }),
      });
      if (!res.isHtmlFallback && !res.ok) {
        throw new Error(res.error || 'Unable to save profile updates.');
      }
      if (res.ok && res.data?.user) {
        const srv = res.data.user;
        setUser((prev) =>
          prev
            ? {
                ...prev,
                displayName: srv.name,
                phone: srv.phone,
                city: srv.city,
                subCity: srv.subCity,
                address: srv.address,
              }
            : prev
        );
      }
    } else {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: nextDisplayName || prev.displayName,
              phone: nextPhone,
              city: nextCity,
              subCity: nextSubCity,
              address: nextAddress,
            }
          : prev
      );
    }

    if (auth.currentUser && auth.currentUser.emailVerified) {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: auth.currentUser.uid,
          displayName: (nextDisplayName || user?.displayName || 'Ifa Client').slice(0, 100),
          email: auth.currentUser.email || user?.email || '',
          phone: nextPhone.slice(0, 30),
          city: nextCity.slice(0, 80),
          subCity: nextSubCity.slice(0, 80),
          address: nextAddress.slice(0, 240),
          role: 'customer',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: (nextDisplayName || user?.displayName || 'Ifa Client').slice(0, 100),
          phone: nextPhone.slice(0, 30),
          city: nextCity.slice(0, 80),
          subCity: nextSubCity.slice(0, 80),
          address: nextAddress.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
    }

    showToast('Profile information saved to database.');
  };

  const handleSignOut = async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setJwtToken(null);
    setAdminToken(null);
    setUser(null);
    setOrders([]);
    showToast('You have been signed out safely.');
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
    showToast(exists ? 'Removed from your wishlist.' : 'Saved to your wishlist.');

    if (auth.currentUser && auth.currentUser.emailVerified) {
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
        console.error('Wishlist cloud sync warning:', err);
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
    // Sync to Express server when available without breaking on static HTML fallback
    await safeFetchJson('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });

    // Update local state + inventory count
    setOrders((prev) => [order, ...prev]);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            phone: prev.phone || order.customerPhone,
            city: prev.city || order.city,
            subCity: prev.subCity || order.subCity || '',
            address: prev.address || order.shippingAddress,
          }
        : prev
    );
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
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          phone: order.customerPhone.slice(0, 30),
          city: order.city.slice(0, 80),
          subCity: (order.subCity || '').slice(0, 80),
          address: order.shippingAddress.slice(0, 240),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } catch (err) {
        console.error('Order cloud sync warning:', err);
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
      authorName: user?.displayName || 'Ifa Fashion Client',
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
        console.error('Review cloud sync warning:', err);
      }
    }
  };

  const handleSubmitInquiry = async (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => {
    const res = await safeFetchJson<{ id?: string; error?: string }>('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok && !res.isHtmlFallback) {
      throw new Error(res.error || 'Failed to send inquiry.');
    }

    const inq: Inquiry = {
      id: res.data?.id || `inq-${Date.now()}`,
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
        console.error('Inquiry cloud sync warning:', err);
      }
    }
  };

  // Admin handlers (persist to both backend catalog DB and Firestore when Google Admin is signed in)
  const handleSaveProduct = async (product: Product, isNew: boolean) => {
    let savedProduct = product;
    const token = await getAdminBearerToken();

    if (token) {
      const res = await safeFetchJson<{ product?: Product; error?: string }>('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(product),
      });
      if (!res.isHtmlFallback) {
        if (!res.ok || !res.data?.product) {
          throw new Error(res.error || 'Failed to save product to store database.');
        }
        savedProduct = res.data.product;
      }
    }

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === savedProduct.id);
      return exists && !isNew
        ? prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
        : exists
          ? prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
          : [savedProduct, ...prev];
    });

    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      const ref = doc(db, 'products', savedProduct.id);
      const safeImages = savedProduct.images.filter((img) => typeof img === 'string' && img.length <= 600);
      if (safeImages.length === 0) {
        safeImages.push('/src/assets/images/product_mens_jordan_nike_shoes_1796631908642.jpg');
      }
      const safeSlug =
        savedProduct.slug && savedProduct.slug.length >= 2 ? savedProduct.slug : savedProduct.id;
      const safeDescription =
        savedProduct.description.trim().length >= 10
          ? savedProduct.description.trim().slice(0, 2500)
          : `${savedProduct.name} — curated men's fashion at Ifa Fashion.`.slice(0, 2500);

      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            name: savedProduct.name.slice(0, 140),
            slug: safeSlug.slice(0, 140),
            category: savedProduct.category.slice(0, 60),
            collectionTag: (savedProduct.collectionTag || '').slice(0, 60),
            priceEtb: savedProduct.priceEtb,
            ...(savedProduct.compareAtEtb ? { compareAtEtb: savedProduct.compareAtEtb } : {}),
            description: safeDescription,
            fabricDetails: (savedProduct.fabricDetails || '').slice(0, 600),
            images: safeImages.slice(0, 6),
            sizes: savedProduct.sizes.length > 0 ? savedProduct.sizes.slice(0, 10) : ['M'],
            colors: savedProduct.colors.length > 0 ? savedProduct.colors.slice(0, 8) : ['Black'],
            sku: savedProduct.sku.length >= 2 ? savedProduct.sku.slice(0, 40) : `IFA-${Date.now().toString().slice(-4)}`,
            stock: Math.max(0, Math.floor(savedProduct.stock)),
            featured: Boolean(savedProduct.featured),
            newArrival: Boolean(savedProduct.newArrival),
            bestSeller: Boolean(savedProduct.bestSeller),
            ratingAvg: savedProduct.ratingAvg || 5.0,
            reviewCount: savedProduct.reviewCount || 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            name: savedProduct.name.slice(0, 140),
            slug: safeSlug.slice(0, 140),
            category: savedProduct.category.slice(0, 60),
            collectionTag: (savedProduct.collectionTag || '').slice(0, 60),
            priceEtb: savedProduct.priceEtb,
            ...(savedProduct.compareAtEtb ? { compareAtEtb: savedProduct.compareAtEtb } : {}),
            description: safeDescription,
            fabricDetails: (savedProduct.fabricDetails || '').slice(0, 600),
            images: safeImages.slice(0, 6),
            sizes: savedProduct.sizes.length > 0 ? savedProduct.sizes.slice(0, 10) : ['M'],
            colors: savedProduct.colors.length > 0 ? savedProduct.colors.slice(0, 8) : ['Black'],
            sku: savedProduct.sku.length >= 2 ? savedProduct.sku.slice(0, 40) : `IFA-${Date.now().toString().slice(-4)}`,
            stock: Math.max(0, Math.floor(savedProduct.stock)),
            featured: Boolean(savedProduct.featured),
            newArrival: Boolean(savedProduct.newArrival),
            bestSeller: Boolean(savedProduct.bestSeller),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Firestore product sync warning:', err);
        showToast('Saved to store database (cloud sync will retry on next Google sign-in).');
      }
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const token = await getAdminBearerToken();
    if (token) {
      await safeFetchJson(`/api/admin/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'products', productId));
      } catch (err) {
        console.error('Firestore product delete warning:', err);
      }
    }
  };

  const handleSaveCategory = async (cat: Category, isNew: boolean) => {
    const token = await getAdminBearerToken();
    let savedCat = cat;
    if (token) {
      const res = await safeFetchJson<{ category?: Category; error?: string }>('/api/admin/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(cat),
      });
      if (!res.isHtmlFallback && res.ok && res.data?.category) {
        savedCat = res.data.category;
      } else if (!res.isHtmlFallback && !res.ok) {
        throw new Error(res.error || 'Failed to save category.');
      }
    }
    setCategories((prev) =>
      isNew ? [...prev, savedCat] : prev.map((c) => (c.id === savedCat.id ? savedCat : c))
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await setDoc(doc(db, 'categories', savedCat.id), {
          name: savedCat.name,
          slug: savedCat.slug.length >= 2 ? savedCat.slug : savedCat.id,
          description: savedCat.description || '',
          sortOrder: savedCat.sortOrder,
          active: savedCat.active,
        });
      } catch (err) {
        console.error('Firestore category sync warning:', err);
      }
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    const token = await getAdminBearerToken();
    if (token) {
      await safeFetchJson(`/api/admin/categories/${encodeURIComponent(catId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'categories', catId));
      } catch (err) {
        console.error('Firestore category delete warning:', err);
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
        const ref = doc(db, 'orders', orderId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            orderStatus,
            trackingNote,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Firestore order update warning:', err);
      }
    }
  };

  const handleSaveCoupon = async (coupon: Coupon, isNew: boolean) => {
    const token = await getAdminBearerToken();
    let savedCoupon = coupon;
    if (token) {
      const res = await safeFetchJson<{ coupon?: Coupon; error?: string }>('/api/admin/coupons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(coupon),
      });
      if (!res.isHtmlFallback && res.ok && res.data?.coupon) {
        savedCoupon = res.data.coupon;
      } else if (!res.isHtmlFallback && !res.ok) {
        throw new Error(res.error || 'Failed to save coupon.');
      }
    }

    setCoupons((prev) =>
      isNew ? [...prev, savedCoupon] : prev.map((c) => (c.id === savedCoupon.id ? savedCoupon : c))
    );
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      const ref = doc(db, 'coupons', savedCoupon.id);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            code: savedCoupon.code,
            discountPercent: savedCoupon.discountPercent,
            minOrderEtb: savedCoupon.minOrderEtb,
            active: savedCoupon.active,
            description: savedCoupon.description || '',
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            code: savedCoupon.code,
            discountPercent: savedCoupon.discountPercent,
            minOrderEtb: savedCoupon.minOrderEtb,
            active: savedCoupon.active,
            description: savedCoupon.description || '',
          });
        }
      } catch (err) {
        console.error('Firestore coupon sync warning:', err);
      }
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    const token = await getAdminBearerToken();
    if (token) {
      await safeFetchJson(`/api/admin/coupons/${encodeURIComponent(couponId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    if (auth.currentUser && auth.currentUser.emailVerified && user?.role === 'admin') {
      try {
        await deleteDoc(doc(db, 'coupons', couponId));
      } catch (err) {
        console.error('Firestore coupon delete warning:', err);
      }
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <ErrorBoundary>
      {route === 'admin' ? (
        <div className="min-h-screen bg-[#FAF9F6] text-[#0A0A0A]">
          <AdminDashboard
            user={user}
            adminToken={adminToken}
            onAdminTokenChange={setAdminToken}
            products={products}
            categories={categories}
            orders={orders}
            coupons={coupons}
            customers={customers}
            inquiries={inquiries}
            onGoogleSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onBackToStore={() => navigate('home')}
            onNotifyAdmin={showToast}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onSaveCoupon={handleSaveCoupon}
            onDeleteCoupon={handleDeleteCoupon}
          />
          {toastMsg && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-[#0A0A0A] text-[#FAF9F6] border border-[#C9A44C]/60 px-4 py-3 text-xs font-medium shadow-xl flex items-center justify-between gap-3"
            >
              <span>{toastMsg}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToastMsg(null)}
                className="text-neutral-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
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
            onNavigate={navigate}
            cartCount={cartCount}
            onOpenCart={() => setCartOpen(true)}
            isAuthenticated={Boolean(user)}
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
                onNavigate={navigate}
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
                onBackToShop={() => navigate('shop')}
                onAddToCart={handleAddToCart}
                onToggleWishlist={handleToggleWishlist}
                onSelectProduct={(p) => {
                  setSelectedProduct(p);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onQuickAdd={handleQuickAdd}
                onSubmitReview={handleSubmitReview}
                onRequireSignIn={() => navigate('account')}
              />
            )}

            {route === 'checkout' && (
              <CheckoutPage
                items={cart}
                coupons={coupons}
                user={user}
                onOrderCreated={handleOrderCreated}
                onClearCart={() => setCart([])}
                onNavigate={navigate}
                onVerifyCouponCode={handleVerifyCouponCode}
              />
            )}

            {route === 'about' && <AboutPage onNavigate={navigate} />}

            {route === 'contact' && (
              <ContactPage user={user} onSubmitInquiry={handleSubmitInquiry} />
            )}

            {route === 'account' && (
              <AccountPage
                user={user}
                jwtToken={jwtToken}
                products={products}
                wishlistIds={wishlistIds}
                orders={orders}
                cartCount={cartCount}
                initialAuthMode={accountAuthMode}
                onGoogleSignIn={handleGoogleSignIn}
                onJwtLogin={handleJwtLogin}
                onJwtRegister={handleJwtRegister}
                onUpdateProfile={handleUpdateProfile}
                onSignOut={handleSignOut}
                onNotifyUser={showToast}
                onSelectProduct={(p) => {
                  setSelectedProduct(p);
                  setRoute('product');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onToggleWishlist={handleToggleWishlist}
                onQuickAdd={handleQuickAdd}
                onNavigate={navigate}
              />
            )}
          </main>

          <Footer onNavigate={navigate} />

          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            items={cart}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveCartItem}
            onCheckout={() => navigate('checkout')}
            onBrowseShop={() => navigate('shop')}
          />

          {toastMsg && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-[#0A0A0A] text-[#FAF9F6] border border-[#C9A44C]/60 px-4 py-3 text-xs font-medium shadow-xl flex items-center justify-between gap-3"
            >
              <span>{toastMsg}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToastMsg(null)}
                className="text-neutral-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </ErrorBoundary>
  );
}
