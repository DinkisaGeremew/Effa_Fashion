import React from 'react';
import { Phone, Send } from 'lucide-react';
import { AppRoute } from '../types';
import { BRAND_LOGO_IMAGE, CONTACT_INFO } from '../data/catalog';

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
            <div className="flex items-center gap-3">
              <img
                src={BRAND_LOGO_IMAGE}
                alt="Ifa Fashion logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain bg-white p-1 shrink-0"
              />
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-white">
                Ifa Fashion
              </h2>
            </div>
            <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">
              Men’s Nike & Jordan shoes, tailored trousers, slim-fit jeans, denim & bomber jackets, shirts, wristwatches, and luxury deodorants.
            </p>
            <div className="space-y-1.5 text-xs text-neutral-300 pt-1">
              <p className="text-[#C9A44C] font-medium">{CONTACT_INFO.street}</p>
              <p className="text-neutral-400">{CONTACT_INFO.streetLocal}</p>
              <p className="flex items-center gap-2 pt-0.5">
                <Phone className="w-3.5 h-3.5 text-[#C9A44C]" />
                <a href={CONTACT_INFO.phoneHref} className="hover:text-[#C9A44C] font-mono">
                  {CONTACT_INFO.phoneDisplay}
                </a>
              </p>
              <p className="flex items-center gap-2">
                <Send className="w-3.5 h-3.5 text-[#C9A44C]" />
                <a
                  href={CONTACT_INFO.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C9A44C]"
                >
                  Telegram: {CONTACT_INFO.telegramChannelHandle}
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href={CONTACT_INFO.telegramUserUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C9A44C] hover:underline"
                >
                  {CONTACT_INFO.telegramUsername}
                </a>
              </p>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-neutral-400 font-semibold">
              Menswear
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button type="button" onClick={() => handleNav('home')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('shop')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Shoes, Jeans & Watches
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('about')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  About Ifa Fashion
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
              Client Portal
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <button type="button" onClick={() => handleNav('account')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Register / Sign In
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('account')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Wishlist & Track Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('checkout')} className="hover:text-[#C9A44C] transition-colors cursor-pointer">
                  Checkout (ETB)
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
              Direct Order Desk:{' '}
              <a href={CONTACT_INFO.phoneHref} className="text-white font-mono hover:text-[#C9A44C]">
                {CONTACT_INFO.phoneDisplay}
              </a>
            </p>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} Ifa Fashion · Burayu Dire. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <a
              href={CONTACT_INFO.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#C9A44C]"
            >
              Telegram Channel
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={CONTACT_INFO.telegramUserUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#C9A44C]"
            >
              {CONTACT_INFO.telegramUsername}
            </a>
            <span aria-hidden="true">·</span>
            <a href={CONTACT_INFO.phoneHref} className="hover:text-[#C9A44C] font-mono">
              {CONTACT_INFO.phoneDisplay}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
