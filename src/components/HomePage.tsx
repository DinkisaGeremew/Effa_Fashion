import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AppRoute, Product } from '../types';
import { HERO_BANNER_IMAGE, TESTIMONIALS } from '../data/catalog';
import { ProductCard } from './ProductCard';

interface HomePageProps {
  products: Product[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (route: AppRoute) => void;
}

type ShowcaseTab = 'featured' | 'new' | 'bestsellers';

export const HomePage: React.FC<HomePageProps> = ({
  products,
  wishlistIds,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('featured');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [newsletterMessage, setNewsletterMessage] = useState('');

  const filteredShowcase = products
    .filter((p) => {
      if (activeTab === 'new') return p.newArrival;
      if (activeTab === 'bestsellers') return p.bestSeller;
      return p.featured;
    })
    .slice(0, 6);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterStatus('loading');
    setNewsletterMessage('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      const data = (await res.json()) as { error?: string; subscribed?: boolean };
      if (!res.ok) {
        throw new Error(data.error || 'Subscription failed.');
      }
      setNewsletterStatus('success');
      setNewsletterMessage('Welcome to the Effa Fashion circle. Use code EFFA15 at checkout.');
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterStatus('error');
      setNewsletterMessage(err instanceof Error ? err.message : 'Unable to subscribe.');
    }
  };

  return (
    <div className="space-y-0">
      {/* 1. Storefront Editorial Hero */}
      <section className="relative bg-[#0A0A0A] text-[#FAF9F6] overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[560px] lg:min-h-[640px]">
          <div className="lg:col-span-5 px-6 sm:px-10 lg:px-12 py-14 lg:py-20 flex flex-col justify-center space-y-6 z-10">
            <p className="text-xs uppercase tracking-[0.22em] text-[#C9A44C] font-medium">
              Addis Ababa Atelier · Season 2026
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-white">
              Contemporary Ethiopian Elegance, Woven in Gold
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-md">
              Handloomed Shemma cotton, architectural tailoring, and geometric gold Tibeb motifs crafted for modern ceremony and everyday luxury.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="px-6 py-3.5 bg-[#C9A44C] text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:bg-[#d8b765] transition-colors cursor-pointer"
              >
                <span>Explore Collection</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="px-5 py-3.5 border border-white/25 text-white text-xs font-medium uppercase tracking-[0.14em] hover:border-[#C9A44C] hover:text-[#C9A44C] transition-colors cursor-pointer"
              >
                Our Story
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[340px] lg:h-full">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Effa Fashion contemporary Ethiopian gold-woven couture gown"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center lg:h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/80 via-[#0A0A0A]/25 to-transparent lg:bg-gradient-to-r lg:from-[#0A0A0A] lg:via-[#0A0A0A]/20 lg:to-transparent" />
          </div>
        </div>
      </section>

      {/* 2. Featured / New Arrivals / Best Sellers Collection */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/8">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
              Curated Wardrobe
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A]">
              Signature Atelier Pieces
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-[#F3F1EC] border border-black/8">
              {(
                [
                  { id: 'featured', label: 'Featured' },
                  { id: 'new', label: 'New Arrivals' },
                  { id: 'bestsellers', label: 'Best Sellers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#0A0A0A] text-white'
                      : 'text-neutral-600 hover:text-[#0A0A0A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-4 py-2 text-xs font-medium text-[#0A0A0A] hover:text-[#B8860B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View Full Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredShowcase.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onSelectProduct={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* 3. Craftsmanship & Promotional Privilege + Adjacent Testimonials */}
      <section className="bg-[#F3F1EC] border-y border-black/8 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="bg-[#0A0A0A] text-[#FAF9F6] p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <p className="text-xs uppercase tracking-[0.2em] text-[#C9A44C]">
                Private Atelier Privilege
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white">
                15% Off First Ceremonial or Tailoring Order
              </h2>
              <p className="text-sm text-neutral-300 max-w-2xl leading-relaxed">
                Apply promo code <span className="font-mono text-[#C9A44C]">EFFA15</span> at checkout on orders over 5,000 ETB. Settle seamlessly in Ethiopian Birr with Chapa, Telebirr, CBE Birr, or Cash on Delivery.
              </p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="px-6 py-3.5 bg-[#FAF9F6] text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#C9A44C] transition-colors cursor-pointer whitespace-nowrap"
              >
                Shop With EFFA15
              </button>
            </div>
          </div>

          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
                  Client Voices
                </p>
                <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A] mt-1">
                  Worn Across Addis Ababa & The Diaspora
                </h2>
              </div>
              <p className="text-xs text-neutral-600">
                4.92 / 5 average client satisfaction across 140+ bespoke and ready-to-wear orders
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TESTIMONIALS.map((item) => (
                <blockquote
                  key={item.name}
                  className="bg-white border border-black/8 p-7 flex flex-col justify-between gap-6"
                >
                  <p className="text-sm text-neutral-700 leading-relaxed">
                    “{item.quote}”
                  </p>
                  <footer className="pt-4 border-t border-black/6">
                    <p className="font-serif text-lg font-semibold text-[#0A0A0A]">
                      {item.name}
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {item.role} <span aria-hidden="true">·</span> {item.location}
                    </p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Newsletter Subscription */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mx-auto text-center space-y-5">
          <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
            Private Lookbook
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A]">
            Receive Seasonal Releases & Trunk Show Invitations
          </h2>
          <p className="text-sm text-neutral-600">
            Be first to reserve limited-run handwoven Shemma capsules and private Bole Atelier fittings.
          </p>

          <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-3 pt-2 max-w-lg mx-auto">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email address for newsletter"
              className="flex-1 px-4 py-3 bg-white border border-black/15 text-sm text-[#0A0A0A] placeholder:text-neutral-400 focus:outline-none focus:border-[#B8860B]"
            />
            <button
              type="submit"
              disabled={newsletterStatus === 'loading'}
              className="px-6 py-3 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {newsletterStatus === 'loading' ? 'Joining...' : 'Subscribe'}
            </button>
          </form>

          {newsletterMessage && (
            <p
              className={`text-xs inline-flex items-center gap-1.5 ${
                newsletterStatus === 'success' ? 'text-emerald-800' : 'text-red-700'
              }`}
            >
              {newsletterStatus === 'success' && <Check className="w-3.5 h-3.5" />}
              <span>{newsletterMessage}</span>
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
