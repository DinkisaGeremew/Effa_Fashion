import React from 'react';
import { AppRoute } from '../types';
import { BRAND_LOGO_IMAGE, CONTACT_INFO } from '../data/catalog';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  return (
    <div className="space-y-20 pb-20">
      <section className="bg-[#0A0A0A] text-[#FAF9F6] py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs uppercase tracking-[0.2em] text-[#C9A44C] font-semibold">
              Our Story · Burayu Dire, Ethiopia
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-white leading-tight">
              Your One-Stop Men’s Style House in Burayu Dire
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
              Located at {CONTACT_INFO.street} ({CONTACT_INFO.streetLocal}), Ifa / Effa Fashion curates authentic-grade Nike & Jordan sneakers, slim-fit jeans, pleated trousers, denim & bomber jackets, crisp shirts, watches, and signature men’s deodorants.
            </p>
          </div>
          <div className="lg:col-span-5 bg-white p-8 flex items-center justify-center border border-white/15">
            <img
              src={BRAND_LOGO_IMAGE}
              alt="Ifa Fashion brand logo featuring Jordan sneakers and denim jacket"
              referrerPolicy="no-referrer"
              className="w-full max-w-[300px] aspect-square object-contain"
            />
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-10">
        <div className="bg-white border border-black/8 p-8 sm:p-10 space-y-4">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
            01. Complete Men’s Lineup
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
            Shoes, Jeans, Trousers, Jackets, Shirts, Watches & Scents
          </h2>
          <p className="text-sm text-neutral-700 leading-relaxed">
            Every drop at Ifa Fashion is selected for sharp everyday wear—from Nike & Jordan high-tops and classic leather shoes to denim jackets, tailored trousers, slim jeans, wristwatches, and long-lasting men’s deodorants.
          </p>
        </div>

        <div className="bg-white border border-black/8 p-8 sm:p-10 space-y-4">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
            02. Exact Address & Direct Contact
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
            {CONTACT_INFO.street}
          </h2>
          <p className="text-sm text-neutral-700 leading-relaxed">
            Visit us in Burayu Dire beside Commercial Bank of Ethiopia ({CONTACT_INFO.streetLocal}), call{' '}
            <a href={CONTACT_INFO.phoneHref} className="font-mono font-semibold underline text-[#0A0A0A]">
              {CONTACT_INFO.phoneDisplay}
            </a>
            , or message{' '}
            <a
              href={CONTACT_INFO.telegramUserUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono font-semibold underline text-[#0A0A0A]"
            >
              {CONTACT_INFO.telegramUsername}
            </a>{' '}
            and follow{' '}
            <a
              href={CONTACT_INFO.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#0A0A0A]"
            >
              {CONTACT_INFO.telegramChannelHandle}
            </a>
            .
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#F3F1EC] border border-black/8 p-8 sm:p-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center">
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">5+</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Men’s Shoes, Apparel, Watch & Scent Lines
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">ETB</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Chapa, Telebirr, CBE Birr & Cash on Delivery
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">Same Day</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Burayu & Addis Ababa Pickup / Delivery
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="px-7 py-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#B8860B] transition-colors cursor-pointer"
          >
            Browse Men’s Collection
          </button>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="px-7 py-3.5 border border-[#0A0A0A] text-[#0A0A0A] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#0A0A0A] hover:text-white transition-colors cursor-pointer"
          >
            View Exact Address & Map
          </button>
        </div>
      </section>
    </div>
  );
};
