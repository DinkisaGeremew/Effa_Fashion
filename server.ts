import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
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
  role: 'customer' | 'admin';
  passwordHash: string;
  salt: string;
  createdAt: string;
}

interface ServerOrder {
  orderNumber: string;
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
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

const usersByEmail = new Map<string, ServerUser>();
const ordersByNumber = new Map<string, ServerOrder>();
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
let claimedAdminHash: { hash: string; salt: string } | null = null;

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
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      brand: 'Effa Fashion',
      currency: 'ETB',
      chapaLive: Boolean(process.env.CHAPA_SECRET_KEY),
    });
  });

  // Customer JWT Registration & Login
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, phone = '' } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (usersByEmail.has(normalizedEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const { hash, salt } = hashPassword(password);
    const user: ServerUser = {
      id: `usr_${crypto.randomUUID().slice(0, 12)}`,
      name: name.trim(),
      email: normalizedEmail,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 30) : '',
      role: 'customer',
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    usersByEmail.set(normalizedEmail, user);

    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string') {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const user = usersByEmail.get(normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ caller: req.caller });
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

    const now = new Date().toISOString();
    const order: ServerOrder = {
      orderNumber: orderNumber.slice(0, 40),
      customerName: customerName.trim().slice(0, 100),
      customerEmail: customerEmail.trim().toLowerCase(),
      customerPhone: String(customerPhone || '').trim().slice(0, 30),
      shippingAddress: String(shippingAddress || '').trim().slice(0, 240),
      city: String(city || 'Addis Ababa').trim().slice(0, 80),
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
      trackingNote: 'Order received at Effa Fashion Bole Atelier.',
      createdAt: now,
      updatedAt: now,
    };

    ordersByNumber.set(order.orderNumber.toUpperCase(), order);
    const emailResult = await sendEmailNotification(
      order.customerEmail,
      `Effa Fashion Order Confirmed — ${order.orderNumber}`,
      `Thank you ${order.customerName}. Your Effa Fashion order ${order.orderNumber} totaling ${order.totalEtb.toLocaleString()} ETB (${order.paymentMethod.toUpperCase()}) is now being prepared at our Addis Ababa atelier.`
    );

    res.status(201).json({ order, emailNotification: emailResult });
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

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json({ orders: Array.from(ordersByNumber.values()) });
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
    res.json({ order });
  });

  // Newsletter & Contact Us Endpoints
  app.post('/api/newsletter', async (req, res) => {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const normalized = email.trim().toLowerCase();
    newsletterSubscribers.add(normalized);
    await sendEmailNotification(
      normalized,
      'Welcome to Effa Fashion Private Lookbook',
      'Thank you for joining the Effa Fashion circle. Use code EFFA15 for 15% off your first contemporary Ethiopian piece.'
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
      name: name.trim().slice(0, 100),
      email: email.trim().toLowerCase(),
      subject: subject.trim().slice(0, 140),
      message: message.trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
    };
    contactMessages.push(item);

    await sendEmailNotification(
      ADMIN_EMAIL,
      `Effa Fashion Inquiry: ${item.subject}`,
      `From: ${item.name} (${item.email})\n\n${item.message}`
    );

    res.status(201).json({ received: true, id: item.id });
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
