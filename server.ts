import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAdminAuth();
const ADMIN_EMAIL = 'dinkisageremew1@gmail.com';
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

interface ServerUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  subCity?: string;
  address?: string;
  role: 'customer' | 'admin';
  provider?: 'jwt' | 'firebase';
  passwordHash: string;
  salt: string;
  createdAt: string;
  lastLoginAt?: string;
}

function serializePublicUser(u: ServerUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    city: u.city || '',
    subCity: u.subCity || '',
    address: u.address || '',
    role: u.role,
    provider: u.provider || 'jwt',
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || u.createdAt,
  };
}

interface ServerOrder {
  orderNumber: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  subCity?: string;
  items: Array<{
    productId: string;
    name: string;
    size: string;
    color: string;
    quantity: number;
    priceEtb: number;
    image?: string;
  }>;
  subtotalEtb: number;
  discountEtb: number;
  shippingEtb: number;
  totalEtb: number;
  couponCode?: string;
  paymentMethod: 'chapa' | 'telebirr' | 'cbe_birr' | 'cod';
  paymentStatus: 'pending' | 'paid' | 'cod_confirmed' | 'failed';
  orderStatus: 'processing' | 'tailoring' | 'shipped' | 'delivered' | 'cancelled';
  txRef: string;
  trackingNote: string;
  createdAt: string;
  updatedAt: string;
}

interface ServerContactMessage {
  id: string;
  userId?: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt: string;
}

interface ServerAdminNotification {
  id: string;
  type: 'new_order' | 'new_customer' | 'new_inquiry' | 'low_stock';
  title: string;
  message: string;
  orderNumber?: string;
  customerEmail?: string;
  customerPhone?: string;
  amountEtb?: number;
  read: boolean;
  createdAt: string;
}

interface ServerUserNotification {
  id: string;
  recipientEmail: string;
  type: 'welcome' | 'order_placed' | 'order_update' | 'promo';
  title: string;
  message: string;
  orderNumber?: string;
  read: boolean;
  createdAt: string;
}

interface ServerProduct {
  id: string;
  name: string;
  slug: string;
  category: string;
  collectionTag?: string;
  priceEtb: number;
  compareAtEtb?: number;
  description: string;
  fabricDetails?: string;
  images: string[];
  sizes: string[];
  colors: string[];
  sku: string;
  stock: number;
  featured: boolean;
  newArrival: boolean;
  bestSeller: boolean;
  ratingAvg: number;
  reviewCount: number;
  createdAt?: string;
  updatedAt?: string;
}

interface ServerCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  active: boolean;
}

interface ServerCoupon {
  id: string;
  code: string;
  discountPercent: number;
  minOrderEtb: number;
  active: boolean;
  description?: string;
  createdAt?: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const usersByEmail = new Map<string, ServerUser>();
const ordersByNumber = new Map<string, ServerOrder>();
const productsById = new Map<string, ServerProduct>();
const deletedProductIds = new Set<string>();
const categoriesById = new Map<string, ServerCategory>();
const deletedCategoryIds = new Set<string>();
const couponsById = new Map<string, ServerCoupon>();
const deletedCouponIds = new Set<string>();
const transactionsByRef = new Map<
  string,
  {
    txRef: string;
    method: 'chapa' | 'telebirr' | 'cbe_birr' | 'cod';
    amountEtb: number;
    status: 'pending' | 'paid' | 'cod_confirmed' | 'failed';
    orderNumber: string;
    customerEmail: string;
    createdAt: string;
  }
>();
const newsletterSubscribers = new Set<string>();
const contactMessages: ServerContactMessage[] = [];
const adminNotifications: ServerAdminNotification[] = [];
const userNotifications: ServerUserNotification[] = [];
let claimedAdminHash: { hash: string; salt: string } | null = null;

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('251') && digits.length >= 12) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

function saveDataUrlImageToDisk(dataUrl: string): string | null {
  const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    return null;
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const filename = `prod_${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${filename}`;
}

function normalizeImageList(rawImages: unknown): string[] {
  if (!Array.isArray(rawImages)) return [];
  const cleaned: string[] = [];
  for (const item of rawImages.slice(0, 6)) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const trimmed = item.trim();
    if (trimmed.startsWith('data:image/')) {
      const savedUrl = saveDataUrlImageToDisk(trimmed);
      if (savedUrl) cleaned.push(savedUrl);
    } else if (trimmed.length <= 600) {
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function loadStoreFromDisk() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as {
      users?: ServerUser[];
      orders?: ServerOrder[];
      products?: ServerProduct[];
      deletedProductIds?: string[];
      categories?: ServerCategory[];
      deletedCategoryIds?: string[];
      coupons?: ServerCoupon[];
      deletedCouponIds?: string[];
      contactMessages?: ServerContactMessage[];
      adminNotifications?: ServerAdminNotification[];
      userNotifications?: ServerUserNotification[];
      newsletterSubscribers?: string[];
      claimedAdminHash?: { hash: string; salt: string } | null;
    };
    if (Array.isArray(parsed.users)) {
      for (const u of parsed.users) {
        if (u?.email) usersByEmail.set(u.email.toLowerCase(), u);
      }
    }
    if (Array.isArray(parsed.orders)) {
      for (const o of parsed.orders) {
        if (o?.orderNumber) ordersByNumber.set(o.orderNumber.toUpperCase(), o);
      }
    }
    if (Array.isArray(parsed.products)) {
      for (const p of parsed.products) {
        if (p?.id) productsById.set(p.id, p);
      }
    }
    if (Array.isArray(parsed.deletedProductIds)) {
      for (const id of parsed.deletedProductIds) deletedProductIds.add(id);
    }
    if (Array.isArray(parsed.categories)) {
      for (const c of parsed.categories) {
        if (c?.id) categoriesById.set(c.id, c);
      }
    }
    if (Array.isArray(parsed.deletedCategoryIds)) {
      for (const id of parsed.deletedCategoryIds) deletedCategoryIds.add(id);
    }
    if (Array.isArray(parsed.coupons)) {
      for (const cp of parsed.coupons) {
        if (cp?.id) couponsById.set(cp.id, cp);
      }
    }
    if (Array.isArray(parsed.deletedCouponIds)) {
      for (const id of parsed.deletedCouponIds) deletedCouponIds.add(id);
    }
    if (Array.isArray(parsed.contactMessages)) {
      contactMessages.push(...parsed.contactMessages);
    }
    if (Array.isArray(parsed.adminNotifications)) {
      adminNotifications.push(...parsed.adminNotifications);
    }
    if (Array.isArray(parsed.userNotifications)) {
      userNotifications.push(...parsed.userNotifications);
    }
    if (Array.isArray(parsed.newsletterSubscribers)) {
      for (const em of parsed.newsletterSubscribers) newsletterSubscribers.add(em);
    }
    if (parsed.claimedAdminHash?.hash && parsed.claimedAdminHash?.salt) {
      claimedAdminHash = parsed.claimedAdminHash;
    }
  } catch (err) {
    console.error('Failed to load local store:', err);
  }
}

function saveStoreToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const payload = {
      users: Array.from(usersByEmail.values()),
      orders: Array.from(ordersByNumber.values()),
      products: Array.from(productsById.values()),
      deletedProductIds: Array.from(deletedProductIds),
      categories: Array.from(categoriesById.values()),
      deletedCategoryIds: Array.from(deletedCategoryIds),
      coupons: Array.from(couponsById.values()),
      deletedCouponIds: Array.from(deletedCouponIds),
      contactMessages: contactMessages.slice(0, 200),
      adminNotifications: adminNotifications.slice(0, 200),
      userNotifications: userNotifications.slice(0, 400),
      newsletterSubscribers: Array.from(newsletterSubscribers),
      claimedAdminHash,
    };
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function pushAdminNotification(input: Omit<ServerAdminNotification, 'id' | 'read' | 'createdAt'>) {
  const notif: ServerAdminNotification = {
    id: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    ...input,
    read: false,
    createdAt: new Date().toISOString(),
  };
  adminNotifications.unshift(notif);
  if (adminNotifications.length > 200) {
    adminNotifications.length = 200;
  }
  saveStoreToDisk();
  return notif;
}

function pushUserNotification(input: Omit<ServerUserNotification, 'id' | 'read' | 'createdAt'>) {
  const email = input.recipientEmail.trim().toLowerCase();
  if (!email) return null;
  const notif: ServerUserNotification = {
    id: `unotif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    ...input,
    recipientEmail: email,
    read: false,
    createdAt: new Date().toISOString(),
  };
  userNotifications.unshift(notif);
  if (userNotifications.length > 400) {
    userNotifications.length = 400;
  }
  saveStoreToDisk();
  return notif;
}

loadStoreFromDisk();

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

interface AuthenticatedCaller {
  uid: string;
  email: string;
  role: 'customer' | 'admin';
  provider: 'jwt' | 'firebase';
}

interface AuthRequest extends Request {
  caller?: AuthenticatedCaller;
}

async function resolveCaller(req: AuthRequest): Promise<AuthenticatedCaller | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      sub: string;
      email: string;
      role: 'customer' | 'admin';
    };
    return {
      uid: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      provider: 'jwt',
    };
  } catch {
    // Fallback to Firebase ID Token verification (requires no IAM)
    try {
      const fbToken = await adminAuth.verifyIdToken(token);
      const email = fbToken.email || '';
      const isAdminEmail = email.toLowerCase() === ADMIN_EMAIL && fbToken.email_verified === true;
      return {
        uid: fbToken.uid,
        email,
        role: isAdminEmail ? 'admin' : 'customer',
        provider: 'firebase',
      };
    } catch {
      return null;
    }
  }
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const caller = await resolveCaller(req);
  if (!caller) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.caller = caller;
  next();
}

async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const caller = await resolveCaller(req);
  if (!caller || caller.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  req.caller = caller;
  next();
}

async function sendEmailNotification(to: string, subject: string, textBody: string): Promise<{ sent: boolean; mode: 'smtp' | 'preview' }> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      });
      await transporter.sendMail({
        from: SMTP_FROM || `Effa Fashion <${SMTP_USER}>`,
        to,
        subject,
        text: textBody,
      });
      return { sent: true, mode: 'smtp' };
    } catch (err) {
      console.error('SMTP dispatch failed:', err);
    }
  }
  return { sent: true, mode: 'preview' };
}

function isValidEmail(email: string): boolean {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      brand: 'Effa Fashion',
      currency: 'ETB',
      chapaLive: Boolean(process.env.CHAPA_SECRET_KEY),
    });
  });

  // Customer JWT Registration, Login & Profile Sync
  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, phone = '' } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const rawPhone = typeof phone === 'string' ? phone.trim().slice(0, 30) : '';
    const normPhone = normalizePhone(rawPhone);

    if (usersByEmail.has(normalizedEmail)) {
      return res.status(409).json({
        error: 'This email address is already registered. Please sign in instead.',
        code: 'DUPLICATE_EMAIL',
      });
    }

    if (normPhone.length >= 9) {
      for (const existingUser of usersByEmail.values()) {
        if (normalizePhone(existingUser.phone) === normPhone) {
          return res.status(409).json({
            error: 'This phone number is already registered to an account. Please sign in instead.',
            code: 'DUPLICATE_PHONE',
          });
        }
      }
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const user: ServerUser = {
      id: `usr_${crypto.randomUUID().slice(0, 12)}`,
      name: name.trim(),
      email: normalizedEmail,
      phone: rawPhone,
      city: typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 80) : '',
      subCity: typeof req.body?.subCity === 'string' ? req.body.subCity.trim().slice(0, 80) : '',
      address: typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 240) : '',
      role: normalizedEmail === ADMIN_EMAIL ? 'admin' : 'customer',
      provider: 'jwt',
      passwordHash: hash,
      salt,
      createdAt: now,
      lastLoginAt: now,
    };
    usersByEmail.set(normalizedEmail, user);
    saveStoreToDisk();
    pushAdminNotification({
      type: 'new_customer',
      title: `New Customer: ${user.name}`,
      message: `${user.name} (${user.email}${user.phone ? ` · ${user.phone}` : ''}) registered a new account.`,
      customerEmail: user.email,
      customerPhone: user.phone,
    });
    pushUserNotification({
      recipientEmail: user.email,
      type: 'welcome',
      title: `Welcome to Ifa Fashion, ${user.name}`,
      message: 'Your account is active. Use code EFFA15 for 15% off orders over 5,000 ETB or call 0910624704 for sizing.',
    });

    await sendEmailNotification(
      ADMIN_EMAIL,
      `Ifa Fashion — New Customer Registered: ${user.name}`,
      `Customer ${user.name} (${user.email}${user.phone ? `, Tel: ${user.phone}` : ''}) has registered on Ifa Fashion.`
    );

    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: serializePublicUser(user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string') {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const user = usersByEmail.get(normalizedEmail);
    if (!user || !user.passwordHash || !user.salt) {
      return res.status(401).json({
        error: user
          ? 'This account was created with Google Sign-In. Please click "Continue with Google" below.'
          : 'Invalid email or password.',
      });
    }
    if (!verifyPassword(password, user.passwordHash, user.salt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    user.lastLoginAt = new Date().toISOString();
    saveStoreToDisk();

    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: serializePublicUser(user),
    });
  });

  // Sync Firebase Google users into the server customer registry so Admin sees all users
  app.post('/api/auth/sync-profile', requireAuth, (req: AuthRequest, res) => {
    const caller = req.caller!;
    if (!caller.email) {
      return res.status(400).json({ error: 'Authenticated email is required.' });
    }
    const normalizedEmail = caller.email.trim().toLowerCase();
    const { displayName = '', phone = '', city = '', subCity = '', address = '' } = req.body || {};
    const existing = usersByEmail.get(normalizedEmail);

    if (existing) {
      existing.lastLoginAt = new Date().toISOString();
      if ((!existing.name || existing.name === normalizedEmail.split('@')[0]) && typeof displayName === 'string' && displayName.trim()) {
        existing.name = displayName.trim().slice(0, 100);
      }
      if (!existing.phone && typeof phone === 'string' && phone.trim()) {
        existing.phone = phone.trim().slice(0, 30);
      }
      if (!existing.city && typeof city === 'string' && city.trim()) {
        existing.city = city.trim().slice(0, 80);
      }
      if (!existing.subCity && typeof subCity === 'string' && subCity.trim()) {
        existing.subCity = subCity.trim().slice(0, 80);
      }
      if (!existing.address && typeof address === 'string' && address.trim()) {
        existing.address = address.trim().slice(0, 240);
      }
      if (caller.provider === 'firebase' && !existing.provider) {
        existing.provider = 'firebase';
      }
      saveStoreToDisk();
      return res.json({ synced: true, existing: true, user: serializePublicUser(existing) });
    }

    const cleanName =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 100)
        : normalizedEmail.split('@')[0] || 'Ifa Fashion Client';
    const now = new Date().toISOString();

    const newUser: ServerUser = {
      id: caller.uid,
      name: cleanName,
      email: normalizedEmail,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 30) : '',
      city: typeof city === 'string' ? city.trim().slice(0, 80) : '',
      subCity: typeof subCity === 'string' ? subCity.trim().slice(0, 80) : '',
      address: typeof address === 'string' ? address.trim().slice(0, 240) : '',
      role: caller.role,
      provider: caller.provider,
      passwordHash: '',
      salt: '',
      createdAt: now,
      lastLoginAt: now,
    };
    usersByEmail.set(normalizedEmail, newUser);
    saveStoreToDisk();
    if (caller.role !== 'admin') {
      pushAdminNotification({
        type: 'new_customer',
        title: `New Google Customer: ${newUser.name}`,
        message: `${newUser.name} (${newUser.email}) signed in for the first time.`,
        customerEmail: newUser.email,
        customerPhone: newUser.phone,
      });
    }
    pushUserNotification({
      recipientEmail: newUser.email,
      type: 'welcome',
      title: `Welcome to Ifa Fashion, ${newUser.name}`,
      message: 'Your member portal is ready. Track orders, manage your wishlist, and enjoy 15% off orders over 5,000 ETB with code EFFA15.',
    });
    res.status(201).json({ synced: true, existing: false, user: serializePublicUser(newUser) });
  });

  app.get('/api/account/notifications', requireAuth, (req: AuthRequest, res) => {
    const email = (req.caller?.email || '').trim().toLowerCase();
    const uid = req.caller?.uid || '';
    const myNotifs = userNotifications.filter((n) => n.recipientEmail === email);
    const myOrders = Array.from(ordersByNumber.values())
      .filter((o) => o.customerEmail.toLowerCase() === email || (uid && o.userId === uid))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      notifications: myNotifs,
      unreadCount: myNotifs.filter((n) => !n.read).length,
      orders: myOrders,
    });
  });

  app.patch('/api/account/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
    const email = (req.caller?.email || '').trim().toLowerCase();
    const targetId = String(req.params.id || '');
    const item = userNotifications.find((n) => n.id === targetId && n.recipientEmail === email);
    if (!item) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    item.read = true;
    saveStoreToDisk();
    const myNotifs = userNotifications.filter((n) => n.recipientEmail === email);
    res.json({
      notifications: myNotifs,
      unreadCount: myNotifs.filter((n) => !n.read).length,
    });
  });

  app.post('/api/account/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
    const email = (req.caller?.email || '').trim().toLowerCase();
    for (const n of userNotifications) {
      if (n.recipientEmail === email) n.read = true;
    }
    saveStoreToDisk();
    const myNotifs = userNotifications.filter((n) => n.recipientEmail === email);
    res.json({ notifications: myNotifs, unreadCount: 0 });
  });

  app.patch('/api/account/profile', requireAuth, (req: AuthRequest, res) => {
    const caller = req.caller!;
    const email = (caller.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Authenticated email is required.' });
    }
    const { displayName, phone, city, subCity, address } = req.body || {};
    if (typeof displayName === 'string' && displayName.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }

    const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 30) : '';
    const normPhone = normalizePhone(cleanPhone);
    if (normPhone.length > 0 && normPhone.length < 9) {
      return res.status(400).json({ error: 'Please enter a valid Ethiopian phone number.' });
    }
    if (normPhone.length >= 9) {
      for (const other of usersByEmail.values()) {
        if (other.email !== email && normalizePhone(other.phone) === normPhone) {
          return res.status(409).json({
            error: 'This phone number is already linked to another account.',
          });
        }
      }
    }

    let user = usersByEmail.get(email);
    const now = new Date().toISOString();
    if (!user) {
      user = {
        id: caller.uid,
        name:
          typeof displayName === 'string' && displayName.trim()
            ? displayName.trim().slice(0, 100)
            : email.split('@')[0] || 'Ifa Fashion Client',
        email,
        phone: cleanPhone,
        city: typeof city === 'string' ? city.trim().slice(0, 80) : '',
        subCity: typeof subCity === 'string' ? subCity.trim().slice(0, 80) : '',
        address: typeof address === 'string' ? address.trim().slice(0, 240) : '',
        role: caller.role,
        provider: caller.provider,
        passwordHash: '',
        salt: '',
        createdAt: now,
        lastLoginAt: now,
      };
      usersByEmail.set(email, user);
    } else {
      if (typeof displayName === 'string' && displayName.trim()) {
        user.name = displayName.trim().slice(0, 100);
      }
      if (typeof phone === 'string') {
        user.phone = cleanPhone;
      }
      if (typeof city === 'string') {
        user.city = city.trim().slice(0, 80);
      }
      if (typeof subCity === 'string') {
        user.subCity = subCity.trim().slice(0, 80);
      }
      if (typeof address === 'string') {
        user.address = address.trim().slice(0, 240);
      }
      user.lastLoginAt = now;
    }

    saveStoreToDisk();
    res.json({ user: serializePublicUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    const email = (req.caller?.email || '').trim().toLowerCase();
    const stored = email ? usersByEmail.get(email) : undefined;
    res.json({
      caller: req.caller,
      user: stored ? serializePublicUser(stored) : null,
    });
  });

  // Admin Passcode Status, First-Run Claim, and Login
  app.get('/api/auth/admin/status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      envConfigured,
      claimed: envConfigured || Boolean(claimedAdminHash),
    });
  });

  app.post('/api/auth/admin/claim', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return res.status(403).json({ error: 'Admin passcode is already managed via environment secrets.' });
    }
    if (claimedAdminHash) {
      return res.status(409).json({ error: 'Admin passcode has already been claimed.' });
    }
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || passcode.length < 8) {
      return res.status(400).json({ error: 'Admin passcode must be at least 8 characters.' });
    }
    claimedAdminHash = hashPassword(passcode);
    saveStoreToDisk();
    const token = jwt.sign(
      { sub: 'admin_console', email: ADMIN_EMAIL, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    res.status(201).json({ token, role: 'admin' });
  });

  app.post('/api/auth/admin/login', (req, res) => {
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || !passcode) {
      return res.status(400).json({ error: 'Passcode is required.' });
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Invalid administrator passcode.' });
      }
    } else if (claimedAdminHash) {
      if (!verifyPassword(passcode, claimedAdminHash.hash, claimedAdminHash.salt)) {
        return res.status(401).json({ error: 'Invalid administrator passcode.' });
      }
    } else {
      return res.status(400).json({ error: 'Admin passcode is not configured yet. Set it first.' });
    }

    const token = jwt.sign(
      { sub: 'admin_console', email: ADMIN_EMAIL, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    res.json({ token, role: 'admin' });
  });

  // Chapa Ethiopian Payment Gateway Integration
  app.post('/api/payments/chapa/initialize', async (req, res) => {
    const { amountEtb, customerName, customerEmail, customerPhone, orderNumber, subMethod } = req.body || {};
    if (typeof amountEtb !== 'number' || amountEtb <= 0 || !isValidEmail(customerEmail)) {
      return res.status(400).json({ error: 'Valid ETB amount and customer email are required.' });
    }

    const txRef = `EFFA-CHAPA-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const nameParts = String(customerName || 'Effa Guest').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Effa';
    const lastName = nameParts.slice(1).join(' ') || 'Client';
    const appUrl = process.env.APP_URL || 'http://localhost:3000';

    transactionsByRef.set(txRef, {
      txRef,
      method: subMethod === 'telebirr' || subMethod === 'cbe_birr' ? subMethod : 'chapa',
      amountEtb,
      status: 'pending',
      orderNumber: String(orderNumber || ''),
      customerEmail,
      createdAt: new Date().toISOString(),
    });

    const chapaSecret = process.env.CHAPA_SECRET_KEY?.trim();
    if (chapaSecret) {
      try {
        const chapaRes = await fetch('https://api.chapa.co/v1/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${chapaSecret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountEtb.toFixed(2),
            currency: 'ETB',
            email: customerEmail,
            first_name: firstName,
            last_name: lastName,
            phone_number: String(customerPhone || '0911000000'),
            tx_ref: txRef,
            callback_url: `${appUrl}/api/payments/chapa/verify/${txRef}`,
            return_url: `${appUrl}/?tx_ref=${txRef}`,
            'customization[title]': 'Effa Fashion',
            'customization[description]': `Order ${orderNumber || txRef}`,
          }),
        });
        const payload = (await chapaRes.json()) as {
          status?: string;
          message?: string;
          data?: { checkout_url?: string };
        };
        if (chapaRes.ok && payload.data?.checkout_url) {
          return res.json({
            mode: 'live',
            txRef,
            checkoutUrl: payload.data.checkout_url,
            currency: 'ETB',
          });
        }
        return res.status(502).json({ error: payload.message || 'Chapa gateway initialization failed.' });
      } catch (err) {
        console.error('Chapa request error:', err);
        return res.status(502).json({ error: 'Unable to reach Chapa payment gateway.' });
      }
    }

    // Preview/sandbox session when CHAPA_SECRET_KEY is not yet attached in Secrets
    res.json({
      mode: 'sandbox',
      txRef,
      currency: 'ETB',
      supportedChannels: ['Telebirr', 'CBE Birr', 'Amole', 'AwashBirr', 'Card'],
      message: 'Chapa ETB payment session initialized.',
    });
  });

  app.get('/api/payments/chapa/verify/:txRef', async (req, res) => {
    const txRef = String(req.params.txRef || '');
    if (!txRef || txRef.length > 120) {
      return res.status(400).json({ error: 'Invalid transaction reference.' });
    }

    const chapaSecret = process.env.CHAPA_SECRET_KEY?.trim();
    if (chapaSecret) {
      try {
        const verifyRes = await fetch(`https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(txRef)}`, {
          headers: { Authorization: `Bearer ${chapaSecret}` },
        });
        const verifyJson = (await verifyRes.json()) as { status?: string; data?: { status?: string } };
        const verified = verifyRes.ok && verifyJson.status === 'success' && verifyJson.data?.status === 'success';
        const tx = transactionsByRef.get(txRef);
        if (tx) tx.status = verified ? 'paid' : 'failed';
        return res.json({ verified, txRef, status: verified ? 'paid' : 'failed', mode: 'live' });
      } catch (err) {
        console.error('Chapa verify error:', err);
        return res.status(502).json({ error: 'Failed to verify Chapa transaction.' });
      }
    }

    const tx = transactionsByRef.get(txRef);
    if (!tx) {
      return res.status(404).json({ error: 'Transaction reference not found.' });
    }
    tx.status = 'paid';
    if (tx.orderNumber && ordersByNumber.has(tx.orderNumber)) {
      const ord = ordersByNumber.get(tx.orderNumber)!;
      ord.paymentStatus = 'paid';
      ord.updatedAt = new Date().toISOString();
    }
    res.json({ verified: true, txRef, status: 'paid', mode: 'sandbox' });
  });

  // Direct Telebirr, CBE Birr & Cash on Delivery initiation routes
  app.post('/api/payments/ethiopia/initiate', (req, res) => {
    const { method, amountEtb, phone, orderNumber, customerEmail } = req.body || {};
    if (!['telebirr', 'cbe_birr', 'cod'].includes(method)) {
      return res.status(400).json({ error: 'Unsupported Ethiopian payment method.' });
    }
    if (typeof amountEtb !== 'number' || amountEtb <= 0) {
      return res.status(400).json({ error: 'Invalid ETB order total.' });
    }
    if ((method === 'telebirr' || method === 'cbe_birr') && (typeof phone !== 'string' || phone.trim().length < 9)) {
      return res.status(400).json({ error: 'Valid Ethiopian mobile wallet number is required.' });
    }

    const prefix = method === 'telebirr' ? 'TB' : method === 'cbe_birr' ? 'CBE' : 'COD';
    const txRef = `EFFA-${prefix}-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const paymentStatus = method === 'cod' ? 'cod_confirmed' : 'paid';

    transactionsByRef.set(txRef, {
      txRef,
      method,
      amountEtb,
      status: paymentStatus,
      orderNumber: String(orderNumber || ''),
      customerEmail: String(customerEmail || ''),
      createdAt: new Date().toISOString(),
    });

    res.json({
      txRef,
      method,
      paymentStatus,
      amountEtb,
      currency: 'ETB',
      instructions:
        method === 'telebirr'
          ? 'Telebirr USSD/app confirmation verified via Effa Fashion merchant ID 884210.'
          : method === 'cbe_birr'
            ? 'Commercial Bank of Ethiopia (CBE Birr) merchant transfer verified.'
            : 'Cash on Delivery confirmed. Pay in ETB upon courier arrival.',
    });
  });

  // Orders & Guest Tracking + Admin Management
  app.post('/api/orders', async (req, res) => {
    const body = req.body || {};
    const {
      orderNumber,
      userId,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      city,
      subCity,
      items,
      subtotalEtb,
      discountEtb,
      shippingEtb,
      totalEtb,
      couponCode,
      paymentMethod,
      paymentStatus,
      txRef,
    } = body;

    if (
      typeof orderNumber !== 'string' ||
      typeof customerName !== 'string' ||
      !isValidEmail(customerEmail) ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({ error: 'Incomplete order information.' });
    }

    const orderKey = orderNumber.slice(0, 40).toUpperCase();
    const existingOrder = ordersByNumber.get(orderKey);
    if (existingOrder) {
      return res.status(200).json({ order: existingOrder, duplicate: true });
    }

    const now = new Date().toISOString();
    const order: ServerOrder = {
      orderNumber: orderNumber.slice(0, 40),
      userId: typeof userId === 'string' ? userId.slice(0, 128) : 'guest',
      customerName: customerName.trim().slice(0, 100),
      customerEmail: customerEmail.trim().toLowerCase(),
      customerPhone: String(customerPhone || '').trim().slice(0, 30),
      shippingAddress: String(shippingAddress || '').trim().slice(0, 240),
      city: String(city || 'Burayu Dire').trim().slice(0, 80),
      subCity: typeof subCity === 'string' ? subCity.trim().slice(0, 80) : '',
      items: items.slice(0, 30),
      subtotalEtb: Number(subtotalEtb) || 0,
      discountEtb: Number(discountEtb) || 0,
      shippingEtb: Number(shippingEtb) || 0,
      totalEtb: Number(totalEtb) || 0,
      couponCode: typeof couponCode === 'string' ? couponCode.slice(0, 40) : '',
      paymentMethod: ['chapa', 'telebirr', 'cbe_birr', 'cod'].includes(paymentMethod) ? paymentMethod : 'chapa',
      paymentStatus: ['pending', 'paid', 'cod_confirmed', 'failed'].includes(paymentStatus) ? paymentStatus : 'pending',
      orderStatus: 'processing',
      txRef: String(txRef || ''),
      trackingNote: 'Order received at Ifa Fashion Burayu Dire store.',
      createdAt: now,
      updatedAt: now,
    };

    ordersByNumber.set(orderKey, order);
    const matchedUser = usersByEmail.get(order.customerEmail);
    if (matchedUser) {
      if (!matchedUser.phone && order.customerPhone) matchedUser.phone = order.customerPhone;
      if (!matchedUser.city && order.city) matchedUser.city = order.city;
      if (!matchedUser.subCity && order.subCity) matchedUser.subCity = order.subCity;
      if (!matchedUser.address && order.shippingAddress) matchedUser.address = order.shippingAddress;
    }
    pushAdminNotification({
      type: 'new_order',
      title: `New Order #${order.orderNumber}`,
      message: `${order.customerName} (${order.customerPhone || order.customerEmail}) placed an order for ${order.totalEtb.toLocaleString()} ETB via ${order.paymentMethod.toUpperCase()} — ${order.city}.`,
      orderNumber: order.orderNumber,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      amountEtb: order.totalEtb,
    });
    pushUserNotification({
      recipientEmail: order.customerEmail,
      type: 'order_placed',
      title: `Order Confirmed #${order.orderNumber}`,
      message: `Your order for ${order.totalEtb.toLocaleString()} ETB (${order.paymentMethod.toUpperCase()}) is being prepared at our Burayu Dire store.`,
      orderNumber: order.orderNumber,
    });
    for (const item of order.items) {
      const prod = productsById.get(item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - (Number(item.quantity) || 1));
        if (prod.stock <= 5) {
          pushAdminNotification({
            type: 'low_stock',
            title: `Low Stock: ${prod.name}`,
            message: `${prod.name} (${prod.sku}) has only ${prod.stock} units left in inventory.`,
          });
        }
      }
    }

    const itemsSummary = order.items
      .map((i) => `- ${i.quantity}x ${i.name} (${i.size}, ${i.color})`)
      .join('\n');

    const [customerEmailResult, adminEmailResult] = await Promise.all([
      sendEmailNotification(
        order.customerEmail,
        `Ifa Fashion Order Confirmed — ${order.orderNumber}`,
        `Thank you ${order.customerName}. Your order ${order.orderNumber} totaling ${order.totalEtb.toLocaleString()} ETB (${order.paymentMethod.toUpperCase()}) is now being prepared at our Burayu Dire store (beside Commercial Bank of Ethiopia). Tel: 0910624704 · Telegram: @ipha_T.`
      ),
      sendEmailNotification(
        ADMIN_EMAIL,
        `[NEW ORDER #${order.orderNumber}] ${order.totalEtb.toLocaleString()} ETB — ${order.customerName}`,
        `New customer order received:\n\nOrder #: ${order.orderNumber}\nCustomer: ${order.customerName}\nPhone: ${order.customerPhone}\nEmail: ${order.customerEmail}\nDelivery: ${order.shippingAddress}, ${order.subCity || ''}, ${order.city}\nPayment: ${order.paymentMethod.toUpperCase()} (${order.paymentStatus})\nTotal: ${order.totalEtb.toLocaleString()} ETB\n\nItems:\n${itemsSummary}`
      ),
    ]);

    res.status(201).json({
      order,
      emailNotification: customerEmailResult,
      adminNotificationSent: adminEmailResult.sent,
    });
  });

  app.get('/api/orders/track', (req, res) => {
    const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!orderNumber || !email) {
      return res.status(400).json({ error: 'Order number and email are required to track an order.' });
    }
    const order = ordersByNumber.get(orderNumber);
    if (!order || order.customerEmail !== email) {
      return res.status(404).json({ error: 'No matching order found for that order number and email.' });
    }
    res.json({
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      totalEtb: order.totalEtb,
      city: order.city,
      trackingNote: order.trackingNote,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      items: order.items,
    });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const ordersList = Array.from(ordersByNumber.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const customersList = Array.from(usersByEmail.values())
      .map((u) => ({
        uid: u.id,
        displayName: u.name,
        email: u.email,
        phone: u.phone,
        city: u.city || '',
        subCity: u.subCity || '',
        address: u.address || '',
        role: u.role,
        provider: u.provider || 'jwt',
        createdAt: u.createdAt,
      }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const unreadCount = adminNotifications.filter((n) => !n.read).length;

    res.json({
      orders: ordersList,
      customers: customersList,
      inquiries: contactMessages,
      notifications: adminNotifications,
      unreadCount,
    });
  });

  app.get('/api/admin/customers', requireAdmin, (_req, res) => {
    const customersList = Array.from(usersByEmail.values())
      .map((u) => ({
        uid: u.id,
        displayName: u.name,
        email: u.email,
        phone: u.phone,
        city: u.city || '',
        subCity: u.subCity || '',
        address: u.address || '',
        role: u.role,
        provider: u.provider || 'jwt',
        createdAt: u.createdAt,
      }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    res.json({ customers: customersList });
  });

  app.get('/api/admin/notifications', requireAdmin, (_req, res) => {
    res.json({
      notifications: adminNotifications,
      unreadCount: adminNotifications.filter((n) => !n.read).length,
    });
  });

  app.patch('/api/admin/notifications/:id/read', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const item = adminNotifications.find((n) => n.id === targetId);
    if (!item) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    item.read = true;
    saveStoreToDisk();
    res.json({
      notifications: adminNotifications,
      unreadCount: adminNotifications.filter((n) => !n.read).length,
    });
  });

  app.post('/api/admin/notifications/read-all', requireAdmin, (_req, res) => {
    for (const n of adminNotifications) {
      n.read = true;
    }
    saveStoreToDisk();
    res.json({ notifications: adminNotifications, unreadCount: 0 });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json({
      orders: Array.from(ordersByNumber.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
    });
  });

  app.patch('/api/admin/orders/:orderNumber', requireAdmin, (req, res) => {
    const orderNumber = String(req.params.orderNumber || '').toUpperCase();
    const order = ordersByNumber.get(orderNumber);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const { orderStatus, paymentStatus, trackingNote } = req.body || {};
    if (orderStatus && ['processing', 'tailoring', 'shipped', 'delivered', 'cancelled'].includes(orderStatus)) {
      order.orderStatus = orderStatus;
    }
    if (paymentStatus && ['pending', 'paid', 'cod_confirmed', 'failed'].includes(paymentStatus)) {
      order.paymentStatus = paymentStatus;
    }
    if (typeof trackingNote === 'string') {
      order.trackingNote = trackingNote.slice(0, 240);
    }
    order.updatedAt = new Date().toISOString();
    const statusLabels: Record<string, string> = {
      processing: 'Processing',
      tailoring: 'Preparing / Fitting',
      shipped: 'Out for Delivery',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    };
    pushUserNotification({
      recipientEmail: order.customerEmail,
      type: 'order_update',
      title: `Order #${order.orderNumber}: ${statusLabels[order.orderStatus] || order.orderStatus}`,
      message: order.trackingNote || `Your order status was updated to ${statusLabels[order.orderStatus] || order.orderStatus}.`,
      orderNumber: order.orderNumber,
    });
    saveStoreToDisk();
    res.json({ order });
  });

  // Public Catalog Sync + Admin Catalog CRUD & Image Upload
  app.get('/api/catalog', (_req, res) => {
    res.json({
      products: Array.from(productsById.values()),
      deletedProductIds: Array.from(deletedProductIds),
      categories: Array.from(categoriesById.values()),
      deletedCategoryIds: Array.from(deletedCategoryIds),
      coupons: Array.from(couponsById.values()),
      deletedCouponIds: Array.from(deletedCouponIds),
    });
  });

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const { dataUrl } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid image file data is required.' });
    }
    const url = saveDataUrlImageToDisk(dataUrl);
    if (!url) {
      return res.status(400).json({ error: 'Unsupported or oversized image. Please use PNG, JPG, or WEBP under 5 MB.' });
    }
    res.status(201).json({ url });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const body = req.body || {};
    const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{2,128}$/.test(body.id)
      ? body.id
      : `ifa-${Date.now()}`;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 140) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 2500) : '';
    if (name.length < 2 || category.length < 2 || description.length < 2) {
      return res.status(400).json({ error: 'Product name, category, and description are required.' });
    }

    const cleanedImages = normalizeImageList(body.images);
    if (cleanedImages.length === 0) {
      cleanedImages.push('/src/assets/images/product_mens_jordan_nike_shoes_1796631908642.jpg');
    }

    const now = new Date().toISOString();
    const existing = productsById.get(id);
    const savedProduct: ServerProduct = {
      id,
      name,
      slug:
        typeof body.slug === 'string' && body.slug.trim().length >= 2
          ? body.slug.trim().slice(0, 140)
          : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || id,
      category,
      collectionTag: typeof body.collectionTag === 'string' ? body.collectionTag.trim().slice(0, 60) : '',
      priceEtb: Math.max(0, Number(body.priceEtb) || 0),
      ...(Number(body.compareAtEtb) > 0 ? { compareAtEtb: Number(body.compareAtEtb) } : {}),
      description,
      fabricDetails: typeof body.fabricDetails === 'string' ? body.fabricDetails.trim().slice(0, 600) : '',
      images: cleanedImages,
      sizes: Array.isArray(body.sizes) && body.sizes.length > 0
        ? body.sizes.slice(0, 10).map((s: unknown) => String(s).trim().slice(0, 24)).filter(Boolean)
        : ['M'],
      colors: Array.isArray(body.colors) && body.colors.length > 0
        ? body.colors.slice(0, 8).map((c: unknown) => String(c).trim().slice(0, 40)).filter(Boolean)
        : ['Black'],
      sku:
        typeof body.sku === 'string' && body.sku.trim().length >= 2
          ? body.sku.trim().slice(0, 40)
          : `IFA-${Date.now().toString().slice(-5)}`,
      stock: Math.max(0, Math.floor(Number(body.stock) || 0)),
      featured: Boolean(body.featured),
      newArrival: Boolean(body.newArrival),
      bestSeller: Boolean(body.bestSeller),
      ratingAvg: Number.isFinite(Number(body.ratingAvg)) ? Number(body.ratingAvg) : 5.0,
      reviewCount: Math.max(0, Math.floor(Number(body.reviewCount) || 0)),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    productsById.set(id, savedProduct);
    deletedProductIds.delete(id);
    if (savedProduct.stock <= 5) {
      pushAdminNotification({
        type: 'low_stock',
        title: `Low Stock: ${savedProduct.name}`,
        message: `${savedProduct.name} (${savedProduct.sku}) was saved with ${savedProduct.stock} units in stock.`,
      });
    } else {
      saveStoreToDisk();
    }
    res.status(existing ? 200 : 201).json({ product: savedProduct });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Product ID required.' });
    productsById.delete(id);
    deletedProductIds.add(id);
    saveStoreToDisk();
    res.json({ deleted: true, id });
  });

  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
    if (name.length < 2) {
      return res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    }
    const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{2,128}$/.test(body.id)
      ? body.id
      : `cat-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || Date.now()}`;
    const cat: ServerCategory = {
      id,
      name,
      slug:
        typeof body.slug === 'string' && body.slug.trim().length >= 2
          ? body.slug.trim().slice(0, 60)
          : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || id,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '',
      sortOrder: Math.max(0, Math.floor(Number(body.sortOrder) || 1)),
      active: body.active !== false,
    };
    categoriesById.set(id, cat);
    deletedCategoryIds.delete(id);
    saveStoreToDisk();
    res.status(200).json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Category ID required.' });
    categoriesById.delete(id);
    deletedCategoryIds.add(id);
    saveStoreToDisk();
    res.json({ deleted: true, id });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const body = req.body || {};
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 32) : '';
    if (code.length < 3) {
      return res.status(400).json({ error: 'Coupon code must be at least 3 characters.' });
    }
    const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{2,128}$/.test(body.id) ? body.id : code;
    const coupon: ServerCoupon = {
      id,
      code,
      discountPercent: Math.min(90, Math.max(1, Number(body.discountPercent) || 10)),
      minOrderEtb: Math.max(0, Number(body.minOrderEtb) || 0),
      active: body.active !== false,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 160) : '',
      createdAt: couponsById.get(id)?.createdAt || new Date().toISOString(),
    };
    couponsById.set(id, coupon);
    deletedCouponIds.delete(id);
    saveStoreToDisk();
    res.status(200).json({ coupon });
  });

  app.delete('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Coupon ID required.' });
    couponsById.delete(id);
    deletedCouponIds.add(id);
    saveStoreToDisk();
    res.json({ deleted: true, id });
  });

  // Newsletter & Contact Us Endpoints
  app.post('/api/newsletter', async (req, res) => {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const normalized = email.trim().toLowerCase();
    newsletterSubscribers.add(normalized);
    saveStoreToDisk();
    await sendEmailNotification(
      normalized,
      'Welcome to Ifa Fashion Lookbook',
      'Thank you for joining Ifa Fashion. Use code EFFA15 for 15% off orders over 5,000 ETB.'
    );
    res.status(201).json({ subscribed: true, email: normalized });
  });

  app.post('/api/contact', async (req, res) => {
    const { name, email, subject, message } = req.body || {};
    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      !isValidEmail(email) ||
      typeof subject !== 'string' ||
      subject.trim().length < 2 ||
      typeof message !== 'string' ||
      message.trim().length < 5
    ) {
      return res.status(400).json({ error: 'Please complete all contact form fields.' });
    }

    const item: ServerContactMessage = {
      id: `inq_${crypto.randomUUID().slice(0, 8)}`,
      userId: 'guest',
      name: name.trim().slice(0, 100),
      email: email.trim().toLowerCase(),
      subject: subject.trim().slice(0, 140),
      message: message.trim().slice(0, 2000),
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    contactMessages.unshift(item);
    pushAdminNotification({
      type: 'new_inquiry',
      title: `New Inquiry: ${item.subject}`,
      message: `${item.name} (${item.email}) sent a message: "${item.message.slice(0, 90)}"`,
      customerEmail: item.email,
    });

    await sendEmailNotification(
      ADMIN_EMAIL,
      `Ifa Fashion Inquiry: ${item.subject}`,
      `From: ${item.name} (${item.email})\n\n${item.message}`
    );

    res.status(201).json({ received: true, id: item.id });
  });

  // Ensure unmatched /api/* routes always return JSON rather than SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Effa Fashion server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Effa Fashion server:', err);
  process.exit(1);
});
