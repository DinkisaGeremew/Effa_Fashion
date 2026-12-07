export type AppRoute =
  | 'home'
  | 'shop'
  | 'product'
  | 'checkout'
  | 'about'
  | 'contact'
  | 'account'
  | 'admin';

export type PaymentMethod = 'chapa' | 'telebirr' | 'cbe_birr' | 'cod';
export type PaymentStatus = 'pending' | 'paid' | 'cod_confirmed' | 'failed';
export type OrderStatus = 'processing' | 'tailoring' | 'shipped' | 'delivered' | 'cancelled';

export interface Product {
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  active: boolean;
}

export interface CartItem {
  product: Product;
  size: string;
  color: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  size: string;
  color: string;
  quantity: number;
  priceEtb: number;
  image?: string;
}

export interface Order {
  id?: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  subCity?: string;
  items: OrderItem[];
  subtotalEtb: number;
  discountEtb: number;
  shippingEtb: number;
  totalEtb: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  txRef?: string;
  trackingNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountPercent: number;
  minOrderEtb: number;
  active: boolean;
  description?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  city?: string;
  subCity?: string;
  address?: string;
  role: 'customer' | 'admin';
  provider: 'firebase' | 'jwt';
  createdAt?: string;
}

export interface Inquiry {
  id: string;
  userId: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt: string;
}

export interface AdminNotification {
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

export interface UserNotification {
  id: string;
  recipientEmail: string;
  type: 'welcome' | 'order_placed' | 'order_update' | 'promo';
  title: string;
  message: string;
  orderNumber?: string;
  read: boolean;
  createdAt: string;
}

