import React from 'react';
import { AppRoute } from '../types';
import { HERO_BANNER_IMAGE } from '../data/catalog';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  return (
    <div className="space-y-20 pb-20">
      <section className="bg-[#0A0A0A] text-[#FAF9F6] py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs uppercase tracking-[0.2em] text-[#C9A44C] font-semibold">
              Our Story · Addis Ababa
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-white leading-tight">
              Where Centuries of Handloomed Heritage Meet Architectural Tailoring
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
              Founded in Bole, Addis Ababa, Effa Fashion collaborates directly with third-generation weavers in Shiro Meda and highland leather tanneries to craft refined silhouettes for contemporary Ethiopian and global wardrobes.
            </p>
          </div>
          <div className="lg:col-span-6 aspect-[16/10] overflow-hidden border border-white/10">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Effa Fashion Addis Ababa atelier craftsmanship"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-10">
        <div className="bg-white border border-black/8 p-8 sm:p-10 space-y-4">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
            01. Our Mission
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
            Elevate Ethiopian Textile Craftsmanship to Global Luxury Standards
          </h2>
          <p className="text-sm text-neutral-700 leading-relaxed">
            Every Effa Fashion piece begins on traditional wooden pit looms using unbleached organic cotton and metallic gold threadwork, then enters our Bole Atelier where master patternmakers cut contemporary coats, structured blazers, and architectural Kemis gowns.
          </p>
        </div>

        <div className="bg-white border border-black/8 p-8 sm:p-10 space-y-4">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
            02. Our Vision
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
            Sustaining Artisan Guilds Through Transparent Design
          </h2>
          <p className="text-sm text-neutral-700 leading-relaxed">
            We envision an African fashion economy where master weavers, embroiderers, and leather artisans share equitably in international luxury value—preserving Tibeb geometry for the next generation while dressing leaders across Addis Ababa and the diaspora.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#F3F1EC] border border-black/8 p-8 sm:p-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center">
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">42+</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Partner Weavers in Shiro Meda
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">100%</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Ethiopian Highland Cotton & Calfskin
            </p>
          </div>
          <div>
            <p className="font-serif text-4xl font-semibold text-[#0A0A0A] tabular-nums">24–48h</p>
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-600 mt-1">
              Addis Ababa Atelier Delivery
            </p>
          </div>
        </div>

        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="px-7 py-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#B8860B] transition-colors cursor-pointer"
          >
            Browse the Collection
          </button>
        </div>
      </section>
    </div>
  );
};
