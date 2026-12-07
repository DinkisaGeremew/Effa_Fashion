import React from 'react';
import { AppRoute } from '../types';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-[#0A0A0A] text-[#FAF9F6] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-5 space-y-4">
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-white">
              Effa Fashion
            </h2>
            <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">
              Contemporary Ethiopian luxury house uniting handloomed Shemma cotton,
              pure highland leather, and geometric gold Tibeb tailoring from our Bole Atelier in Addis Ababa.
            </p>
            <p className="text-xs text-[#C9A44C] tracking-wide">
              Bole Medhanialem · Cameroon Street · Addis Ababa, Ethiopia
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-neutral-400 font-semibold">
              Storefront
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button type="button" onClick={() => handleNav('home')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Shop Collection
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('about')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Atelier Story
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('contact')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Contact & Map
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-neutral-400 font-semibold">
              Client Services
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button type="button" onClick={() => handleNav('account')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Account & Wishlist
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('account')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Track Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('checkout')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Checkout (ETB)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('admin')} className="text-[#C9A44C] hover:underline transition-colors cursor-pointer">
                  Admin Dashboard
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-neutral-400 font-semibold">
              Ethiopian Payments
            </h3>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Chapa Gateway · Telebirr · Commercial Bank of Ethiopia (CBE Birr) · Cash on Delivery
            </p>
            <p className="text-xs text-neutral-400">
              Atelier Concierge: +251 11 667 8900
            </p>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} Effa Fashion Addis Ababa. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span>Instagram</span>
            <span aria-hidden="true">·</span>
            <span>Pinterest</span>
            <span aria-hidden="true">·</span>
            <span>TikTok</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
