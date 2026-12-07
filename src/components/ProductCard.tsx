import React, { useState } from 'react';
import { Heart, Plus } from 'lucide-react';
import { Product } from '../types';
import { formatEtb } from '../lib/format';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const primaryImage = product.images[0];

  const statusLabel =
    product.stock <= 0
      ? 'Sold Out'
      : product.stock <= 5
        ? 'Limited Run'
        : product.newArrival
          ? 'New Arrival'
          : 'In Stock';

  return (
    <article className="group flex flex-col bg-white border border-black/8 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(10,10,10,0.18)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC]">
        <button
          type="button"
          onClick={() => onSelectProduct(product)}
          className="w-full h-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8860B]"
          aria-label={`View ${product.name}`}
        >
          {primaryImage && !imgFailed ? (
            <img
              src={primaryImage}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#EFECE4] via-[#E7E1D3] to-[#DED6C3] flex flex-col items-center justify-center p-6 text-center">
              <span className="font-serif text-lg text-[#0A0A0A]">{product.name}</span>
              <span className="text-xs text-neutral-600 mt-1">{product.category}</span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-3 right-3 w-9 h-9 bg-white/90 backdrop-blur-sm border border-black/10 flex items-center justify-center text-[#0A0A0A] hover:border-[#B8860B] transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-[#B8860B] text-[#B8860B]' : 'text-neutral-700'}`}
          />
        </button>

        {product.stock > 0 && (
          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            className="absolute bottom-3 right-3 px-3 py-1.5 bg-[#0A0A0A]/90 backdrop-blur-sm text-white text-xs font-medium inline-flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200 hover:bg-[#B8860B] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Quick Add</span>
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <span className="uppercase tracking-[0.12em]">{product.category}</span>
            <span aria-hidden="true">·</span>
            <span className={product.stock <= 0 ? 'text-red-700 font-medium' : 'text-[#B8860B]'}>
              {statusLabel}
            </span>
          </div>
          <h3 className="mt-1.5 font-serif text-xl font-semibold text-[#0A0A0A] leading-snug">
            <button
              type="button"
              onClick={() => onSelectProduct(product)}
              className="text-left hover:text-[#B8860B] transition-colors cursor-pointer"
            >
              {product.name}
            </button>
          </h3>
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-black/6">
          <div className="flex items-baseline gap-2.5 tabular-nums">
            <span className="text-[15px] font-semibold text-[#0A0A0A]">
              {formatEtb(product.priceEtb)}
            </span>
            {product.compareAtEtb && product.compareAtEtb > product.priceEtb && (
              <span className="text-xs text-neutral-400 line-through">
                {formatEtb(product.compareAtEtb)}
              </span>
            )}
          </div>
          <span className="text-xs text-neutral-500 tabular-nums">
            ★ {product.ratingAvg.toFixed(1)}
          </span>
        </div>
      </div>
    </article>
  );
};
