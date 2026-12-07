import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Category, Product } from '../types';
import { ProductCard } from './ProductCard';

interface ShopPageProps {
  products: Product[];
  categories: Category[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'popular';

export const ShopPage: React.FC<ShopPageProps> = ({
  products,
  categories,
  wishlistIds,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
      const searchMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceEtb - b.priceEtb;
      if (sortBy === 'price-desc') return b.priceEtb - a.priceEtb;
      if (sortBy === 'popular') return b.reviewCount - a.reviewCount;
      if (sortBy === 'newest') return Number(b.newArrival) - Number(a.newArrival);
      return Number(b.featured) - Number(a.featured);
    });
  }, [products, selectedCategory, searchQuery, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="border-b border-black/8 pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-[#B8860B] font-semibold">
            Ifa / Effa Fashion Menswear
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#0A0A0A]">
            The Men’s Collection
          </h1>
          <p className="text-sm text-neutral-600 max-w-xl">
            Nike & Jordan sneakers, slim-fit jeans, pleated trousers, denim & bomber jackets, crisp shirts, watches, and men’s deodorants.
          </p>
        </div>

        <p className="text-xs text-neutral-500 tabular-nums">
          Showing {filteredProducts.length} of {products.length} pieces
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-5">
        <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Nike, Jordan, jeans, jacket, watch, deodorant..."
              aria-label="Search products"
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-black/15 text-sm text-[#0A0A0A] placeholder:text-neutral-400 focus:outline-none focus:border-[#B8860B]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#0A0A0A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <SlidersHorizontal className="w-4 h-4 text-neutral-500 shrink-0" />
            <label htmlFor="sort-select" className="text-xs text-neutral-600 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3.5 py-2.5 bg-white border border-black/15 text-xs font-medium text-[#0A0A0A] focus:outline-none focus:border-[#B8860B] cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest Arrivals</option>
              <option value="popular">Most Popular</option>
              <option value="price-asc">Price: Low to High (ETB)</option>
              <option value="price-desc">Price: High to Low (ETB)</option>
            </select>
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                : 'bg-white text-neutral-700 border-black/12 hover:border-[#B8860B]'
            }`}
          >
            All Pieces
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                selectedCategory === cat.name
                  ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                  : 'bg-white text-neutral-700 border-black/12 hover:border-[#B8860B]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-black/8 p-14 text-center space-y-3">
          <p className="font-serif text-2xl font-semibold text-[#0A0A0A]">
            No pieces matched your filter
          </p>
          <p className="text-sm text-neutral-500">
            Try clearing your search or selecting another category.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
            }}
            className="mt-2 px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-medium uppercase tracking-wider cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredProducts.map((product) => (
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
      )}
    </div>
  );
};
