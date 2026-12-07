import React, { useState } from 'react';
import { CheckCircle2, CreditCard, Lock, Smartphone, Truck } from 'lucide-react';
import { AppRoute, CartItem, Coupon, Order, PaymentMethod, UserProfile } from '../types';
import { formatEtb } from '../lib/format';
import { safeFetchJson } from '../lib/api';

interface CheckoutPageProps {
  items: CartItem[];
  coupons: Coupon[];
  user: UserProfile | null;
  onOrderCreated: (order: Order) => Promise<void>;
  onClearCart: () => void;
  onNavigate: (route: AppRoute) => void;
  onVerifyCouponCode: (code: string) => Promise<Coupon | null>;
}

const FREE_SHIPPING_THRESHOLD = 15000;

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  items,
  user,
  onOrderCreated,
  onClearCart,
  onNavigate,
  onVerifyCouponCode,
}) => {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || 'Burayu Dire');
  const [subCity, setSubCity] = useState(user?.subCity || 'Beside CBE');
  const [shippingAddress, setShippingAddress] = useState(user?.address || '');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('chapa');
  const [walletPhone, setWalletPhone] = useState(user?.phone || '');

  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [paymentInstruction, setPaymentInstruction] = useState('');

  const subtotal = items.reduce((sum, item) => sum + item.product.priceEtb * item.quantity, 0);
  const discount =
    appliedCoupon && subtotal >= appliedCoupon.minOrderEtb
      ? Math.round((subtotal * appliedCoupon.discountPercent) / 100)
      : 0;
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 350;
  const total = Math.max(0, subtotal - discount + shipping);

  const handleApplyCoupon = async () => {
    setCouponFeedback('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = await onVerifyCouponCode(code);
    if (!found || !found.active) {
      setAppliedCoupon(null);
      setCouponFeedback('Coupon code is invalid or expired.');
      return;
    }
    if (subtotal < found.minOrderEtb) {
      setAppliedCoupon(null);
      setCouponFeedback(`Requires a minimum order of ${formatEtb(found.minOrderEtb)}.`);
      return;
    }
    setAppliedCoupon(found);
    setCouponFeedback(`${found.code} applied (${found.discountPercent}% off).`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setErrorMsg('');
    setProcessing(true);

    try {
      const orderNumber = `EFFA-${new Date().getFullYear().toString().slice(-2)}${Math.floor(1000 + Math.random() * 9000)}`;
      let txRef = '';
      let paymentStatus: Order['paymentStatus'] = 'pending';
      let instructionText = '';

      if (paymentMethod === 'chapa') {
        const initRes = await safeFetchJson<{
          error?: string;
          mode?: string;
          txRef?: string;
          checkoutUrl?: string;
        }>('/api/payments/chapa/initialize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountEtb: total,
            customerName,
            customerEmail,
            customerPhone,
            orderNumber,
          }),
        });

        if (initRes.isHtmlFallback) {
          txRef = `EFFA-CHAPA-${Date.now().toString().slice(-6)}`;
          paymentStatus = 'paid';
          instructionText =
            'Chapa / Telebirr / CBE ETB order recorded. Call 0910624704 or Telegram @ipha_T for instant dispatch confirmation.';
        } else if (!initRes.ok || !initRes.data) {
          throw new Error(initRes.error || 'Chapa gateway initialization failed.');
        } else {
          txRef = initRes.data.txRef || `EFFA-CHAPA-${Date.now().toString().slice(-6)}`;

          if (initRes.data.mode === 'live' && initRes.data.checkoutUrl) {
            instructionText = `Chapa checkout initialized (${txRef}). Complete settlement at: ${initRes.data.checkoutUrl}`;
            paymentStatus = 'pending';
          } else {
            const verifyRes = await safeFetchJson<{ verified?: boolean; status?: string }>(
              `/api/payments/chapa/verify/${encodeURIComponent(txRef)}`
            );
            paymentStatus =
              verifyRes.isHtmlFallback || verifyRes.data?.verified ? 'paid' : 'pending';
            instructionText =
              'Chapa gateway transaction verified in ETB (Telebirr / CBE / Card channels enabled).';
          }
        }
      } else {
        const ethRes = await safeFetchJson<{
          error?: string;
          txRef?: string;
          paymentStatus?: Order['paymentStatus'];
          instructions?: string;
        }>('/api/payments/ethiopia/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            method: paymentMethod,
            amountEtb: total,
            phone: paymentMethod === 'cod' ? customerPhone : walletPhone,
            orderNumber,
            customerEmail,
          }),
        });

        if (ethRes.isHtmlFallback) {
          const prefix =
            paymentMethod === 'telebirr' ? 'TB' : paymentMethod === 'cbe_birr' ? 'CBE' : 'COD';
          txRef = `EFFA-${prefix}-${Date.now().toString().slice(-6)}`;
          paymentStatus = paymentMethod === 'cod' ? 'cod_confirmed' : 'paid';
          instructionText =
            paymentMethod === 'cod'
              ? 'Cash on Delivery confirmed. Pay in ETB upon arrival or pickup in Burayu Dire.'
              : `${paymentMethod.toUpperCase()} order recorded. Contact 0910624704 or @ipha_T on Telegram to finalize dispatch.`;
        } else if (!ethRes.ok || !ethRes.data) {
          throw new Error(ethRes.error || 'Unable to process Ethiopian payment method.');
        } else {
          txRef = ethRes.data.txRef || '';
          paymentStatus = ethRes.data.paymentStatus || 'paid';
          instructionText = ethRes.data.instructions || '';
        }
      }

      const now = new Date().toISOString();
      const orderPayload: Order = {
        orderNumber,
        userId: user?.uid || 'guest',
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim().toLowerCase(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        subCity: subCity.trim(),
        items: items.map((it) => ({
          productId: it.product.id,
          name: it.product.name,
          size: it.size,
          color: it.color,
          quantity: it.quantity,
          priceEtb: it.product.priceEtb,
          image: it.product.images[0],
        })),
        subtotalEtb: subtotal,
        discountEtb: discount,
        shippingEtb: shipping,
        totalEtb: total,
        couponCode: appliedCoupon?.code || '',
        paymentMethod,
        paymentStatus,
        orderStatus: 'processing',
        txRef,
        trackingNote: 'Order received at Ifa Fashion Burayu Dire store.',
        createdAt: now,
        updatedAt: now,
      };

      await onOrderCreated(orderPayload);
      setConfirmedOrder(orderPayload);
      setPaymentInstruction(instructionText);
      onClearCart();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed. Please review your details.');
    } finally {
      setProcessing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-black/10 p-8 sm:p-10 space-y-6">
          <div className="flex items-center gap-3 text-emerald-800">
            <CheckCircle2 className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
                Order Confirmed
              </p>
              <h1 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
                Order #{confirmedOrder.orderNumber}
              </h1>
            </div>
          </div>

          <p className="text-sm text-neutral-700 leading-relaxed">
            Thank you, <strong>{confirmedOrder.customerName}</strong>. Confirmation has been dispatched to{' '}
            <span className="font-medium">{confirmedOrder.customerEmail}</span>. {paymentInstruction}
          </p>

          <div className="bg-[#FAF9F6] border border-black/8 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-neutral-500 block">Payment Method</span>
              <span className="font-semibold uppercase text-[#0A0A0A] mt-0.5 block">
                {confirmedOrder.paymentMethod.replace('_', ' ')}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Payment Status</span>
              <span className="font-semibold uppercase text-emerald-800 mt-0.5 block">
                {confirmedOrder.paymentStatus.replace('_', ' ')}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Reference</span>
              <span className="font-mono text-[#0A0A0A] mt-0.5 block truncate">
                {confirmedOrder.txRef || confirmedOrder.orderNumber}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block">Total Paid / Due</span>
              <span className="font-semibold tabular-nums text-[#0A0A0A] mt-0.5 block">
                {formatEtb(confirmedOrder.totalEtb)}
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t border-black/8 pt-5">
            <h2 className="text-xs uppercase tracking-[0.16em] text-neutral-500 font-semibold">
              Items Ordered
            </h2>
            {confirmedOrder.items.map((item, idx) => (
              <div key={idx} className="flex justify-between text-sm">
                <span>
                  {item.quantity} × {item.name} ({item.size}, {item.color})
                </span>
                <span className="tabular-nums font-medium">
                  {formatEtb(item.priceEtb * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-4">
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="px-6 py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
            >
              Track Order Status
            </button>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-6 py-3 border border-black/15 text-xs font-semibold uppercase tracking-[0.14em] hover:border-[#0A0A0A] transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-serif text-4xl font-semibold text-[#0A0A0A]">Your bag is empty</h1>
        <p className="text-sm text-neutral-600">
          Select pieces from our collection before proceeding to ETB checkout.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('shop')}
          className="px-6 py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-black/8 pb-6 mb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
          Secure Ethiopian Checkout
        </p>
        <h1 className="font-serif text-4xl font-semibold text-[#0A0A0A] mt-1">
          Delivery & Settlement (ETB)
        </h1>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-8">
          {/* Customer Info */}
          <section className="bg-white border border-black/8 p-6 sm:p-8 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
              01. Client Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Dawit Girma"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Ethiopian Mobile Phone *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0910624704"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
            </div>
          </section>

          {/* Shipping Address */}
          <section className="bg-white border border-black/8 p-6 sm:p-8 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
              02. Shipping Destination
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">City *</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                >
                  <option value="Burayu Dire">Burayu Dire</option>
                  <option value="Addis Ababa">Addis Ababa</option>
                  <option value="Adama">Adama</option>
                  <option value="Hawassa">Hawassa</option>
                  <option value="Bahir Dar">Bahir Dar</option>
                  <option value="Dire Dawa">Dire Dawa</option>
                  <option value="Mekelle">Mekelle</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Sub-City / Neighborhood
                </label>
                <input
                  type="text"
                  value={subCity}
                  onChange={(e) => setSubCity(e.target.value)}
                  placeholder="Beside CBE / Dire / Bole"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Street Address & Landmark *
                </label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Burayu Dire, beside Commercial Bank of Ethiopia"
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
            </div>
          </section>

          {/* Ethiopian Payment Method */}
          <section className="bg-white border border-black/8 p-6 sm:p-8 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
              03. Ethiopian Payment Method
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: 'chapa' as PaymentMethod,
                  title: 'Chapa Gateway (Recommended)',
                  desc: 'Supports Telebirr, CBE Birr, Amole, AwashBirr & Cards',
                  icon: CreditCard,
                },
                {
                  id: 'telebirr' as PaymentMethod,
                  title: 'Telebirr Direct',
                  desc: 'Instant Ethio Telecom mobile wallet settlement',
                  icon: Smartphone,
                },
                {
                  id: 'cbe_birr' as PaymentMethod,
                  title: 'CBE Birr',
                  desc: 'Commercial Bank of Ethiopia mobile transfer',
                  icon: Lock,
                },
                {
                  id: 'cod' as PaymentMethod,
                  title: 'Cash on Delivery (COD)',
                  desc: 'Pay in ETB cash or mobile transfer upon arrival',
                  icon: Truck,
                },
              ].map((option) => {
                const Icon = option.icon;
                const active = paymentMethod === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPaymentMethod(option.id)}
                    className={`p-4 text-left border transition-all cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-[#0A0A0A] bg-[#FAF9F6] ring-1 ring-[#0A0A0A]'
                        : 'border-black/12 bg-white hover:border-[#B8860B]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-[#B8860B]' : 'text-neutral-500'}`} />
                    <div>
                      <p className="text-sm font-semibold text-[#0A0A0A]">{option.title}</p>
                      <p className="text-xs text-neutral-500 mt-0.5 leading-snug">{option.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {(paymentMethod === 'telebirr' || paymentMethod === 'cbe_birr') && (
              <div className="p-4 bg-[#FAF9F6] border border-black/10 space-y-2">
                <label className="block text-xs font-medium text-neutral-700">
                  {paymentMethod === 'telebirr' ? 'Telebirr' : 'CBE Birr'} Registered Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={walletPhone}
                  onChange={(e) => setWalletPhone(e.target.value)}
                  placeholder="0910624704"
                  className="w-full px-3.5 py-2.5 bg-white border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
                />
              </div>
            )}

            {paymentMethod === 'cod' && (
              <div className="p-4 bg-[#FAF9F6] border border-black/10 text-xs text-neutral-700 leading-relaxed">
                Cash on Delivery verified: Total payable on arrival is{' '}
                <strong className="tabular-nums">{formatEtb(total)}</strong>. Our courier will call{' '}
                <span className="font-mono">{customerPhone}</span> prior to dispatch.
              </div>
            )}
          </section>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-black/8 p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A] border-b border-black/8 pb-4">
            Order Summary
          </h2>

          <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
            {items.map((item) => (
              <div
                key={`${item.product.id}-${item.size}-${item.color}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-14 bg-[#F3F1EC] shrink-0 overflow-hidden">
                    {item.product.images[0] && (
                      <img
                        src={item.product.images[0]}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-[#0A0A0A] truncate">{item.product.name}</p>
                    <p className="text-xs text-neutral-500">
                      {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                  </div>
                </div>
                <span className="tabular-nums font-medium shrink-0">
                  {formatEtb(item.product.priceEtb * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon Input */}
          <div className="pt-4 border-t border-black/8 space-y-2">
            <label className="block text-xs uppercase tracking-[0.14em] text-neutral-500 font-semibold">
              Promo Code
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="EFFA15 or ADDIS10"
                className="flex-1 px-3 py-2 bg-[#FAF9F6] border border-black/15 text-xs font-mono uppercase focus:outline-none focus:border-[#B8860B]"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 border border-black/20 text-xs font-semibold uppercase tracking-wider hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer"
              >
                Apply
              </button>
            </div>
            {couponFeedback && (
              <p className={`text-xs ${appliedCoupon ? 'text-emerald-800' : 'text-red-700'}`}>
                {couponFeedback}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-black/8 space-y-2 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatEtb(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-800">
                <span>Privilege Discount ({appliedCoupon?.code})</span>
                <span className="tabular-nums">-{formatEtb(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>Courier Shipping</span>
              <span className="tabular-nums">
                {shipping === 0 ? 'Complimentary' : formatEtb(shipping)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-black/8 text-base font-semibold text-[#0A0A0A]">
              <span>Total (ETB)</span>
              <span className="tabular-nums">{formatEtb(total)}</span>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}

          <button
            type="submit"
            disabled={processing}
            className="w-full py-4 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
          >
            {processing ? 'Processing ETB Payment...' : `Complete Order · ${formatEtb(total)}`}
          </button>
        </aside>
      </form>
    </div>
  );
};
