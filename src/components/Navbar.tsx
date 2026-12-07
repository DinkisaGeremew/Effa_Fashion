import React, { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { AppRoute } from '../types';
import { BRAND_LOGO_IMAGE } from '../data/catalog';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  cartCount: number;
  onOpenCart: () => void;
  isAuthenticated?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRoute,
  onNavigate,
  cartCount,
  onOpenCart,
  isAuthenticated = false,
}) => {
  const [promoVisible, setPromoVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; route: AppRoute }> = [
    { label: 'Home', route: 'home' },
    { label: 'Shop', route: 'shop' },
    { label: 'About', route: 'about' },
    { label: 'Contact', route: 'contact' },
    { label: isAuthenticated ? 'Account' : 'Register', route: 'account' },
  ];

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="sticky top-0 z-40">
      {promoVisible && (
        <div className="bg-[#0A0A0A] text-[#FAF9F6] h-9 px-4 flex items-center justify-center relative text-xs tracking-wide">
          <p className="truncate pr-6 text-center">
            Burayu Dire · Beside Commercial Bank of Ethiopia{' '}
            <span className="mx-1.5 text-[#C9A44C]" aria-hidden="true">
              ·
            </span>{' '}
            Code <span className="font-mono text-[#C9A44C]">EFFA15</span> for 15% off
          </p>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setPromoVisible(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-[#FAF9F6]/90 backdrop-blur-md border-b border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand logo + wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="inline-flex items-center gap-2.5 font-serif text-2xl font-semibold tracking-tight text-[#0A0A0A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8860B]"
          >
            <img
              src={BRAND_LOGO_IMAGE}
              alt="Ifa Fashion logo"
              referrerPolicy="no-referrer"
              className="h-9 w-9 object-contain bg-white border border-black/10 p-0.5 shrink-0"
            />
            <span>Ifa Fashion</span>
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600"
          >
            {navItems.map((item) => {
              const active =
                currentRoute === item.route ||
                (item.route === 'shop' && currentRoute === 'product');
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8860B] ${
                    active ? 'text-[#0A0A0A]' : 'hover:text-[#0A0A0A]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#B8860B]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A0A0A] text-[#FAF9F6] text-xs font-medium tracking-wide hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8860B]"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#C9A44C]" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 text-[#0A0A0A] hover:bg-black/5 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="md:hidden border-t border-black/8 bg-[#FAF9F6] px-4 py-4 flex flex-col gap-2"
          >
            {navItems.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`text-left px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0A0A0A] text-[#FAF9F6]'
                      : 'text-neutral-700 hover:bg-black/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </header>
    </div>
  );
};
