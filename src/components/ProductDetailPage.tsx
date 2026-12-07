import React, { useEffect, useState } from 'react';
import { ArrowLeft, Heart, Minus, Plus, ShieldCheck, Star, Truck } from 'lucide-react';
import { Product, Review, UserProfile } from '../types';
import { formatEtb, formatShortDate } from '../lib/format';
import { ProductCard } from './ProductCard';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  reviews: Review[];
  wishlistIds: string[];
  user: UserProfile | null;
  onBackToShop: () => void;
  onAddToCart: (product: Product, size: string, color: string, quantity: number) => void;
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onSubmitReview: (payload: { productId: string; rating: number; title: string; comment: string }) => Promise<void>;
  onRequireSignIn: () => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  allProducts,
  reviews,
  wishlistIds,
  user,
  onBackToShop,
  onAddToCart,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
  onSubmitReview,
  onRequireSignIn,
}) => {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState(product.sizes[0] || 'M');
  const [selectedColor, setSelectedColor] = useState(product.colors[0] || 'Obsidian');
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  useEffect(() => {
    setActiveImgIdx(0);
    setSelectedSize(product.sizes[0] || 'M');
    setSelectedColor(product.colors[0] || 'Obsidian');
    setQuantity(1);
  }, [product]);

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id && (p.category === product.category || p.featured))
    .slice(0, 3);

  const isWishlisted = wishlistIds.includes(product.id);

  const handleAdd = () => {
    if (product.stock <= 0) return;
    onAddToCart(product, selectedSize, selectedColor, quantity);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 5) {
      setReviewError('Please enter a review headline and at least 5 characters of feedback.');
      return;
    }
    setReviewBusy(true);
    try {
      await onSubmitReview({
        productId: product.id,
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess('Thank you — your review is now published.');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-20">
      <div>
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-neutral-600 hover:text-[#0A0A0A] mb-8 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Collection</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Multi-Image Gallery */}
          <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24">
            <div className="aspect-[4/3] w-full bg-[#F3F1EC] overflow-hidden border border-black/8">
              {product.images[activeImgIdx] ? (
                <img
                  src={product.images[activeImgIdx]}
                  alt={`${product.name} view ${activeImgIdx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full bg-[#EAE5D8] flex items-center justify-center font-serif text-xl">
                  {product.name}
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                {product.images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`aspect-[4/3] overflow-hidden border transition-all cursor-pointer ${
                      activeImgIdx === idx
                        ? 'border-[#0A0A0A] ring-1 ring-[#0A0A0A]'
                        : 'border-black/10 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="lg:col-span-5 bg-white border border-black/8 p-7 sm:p-8 space-y-6 lg:sticky lg:top-24">
            <div className="space-y-2 border-b border-black/8 pb-5">
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                <span className="uppercase tracking-[0.14em]">{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0A0A0A] leading-tight">
                {product.name}
              </h1>

              <div className="flex items-baseline justify-between pt-2">
                <div className="flex items-baseline gap-3 tabular-nums">
                  <span className="text-2xl font-semibold text-[#0A0A0A]">
                    {formatEtb(product.priceEtb)}
                  </span>
                  {product.compareAtEtb && product.compareAtEtb > product.priceEtb && (
                    <span className="text-sm text-neutral-400 line-through">
                      {formatEtb(product.compareAtEtb)}
                    </span>
                  )}
                </div>

                <span className="text-xs font-medium text-[#B8860B] tabular-nums">
                  {product.stock > 0 ? `${product.stock} in atelier stock` : 'Out of stock'}
                </span>
              </div>
            </div>

            <p className="text-sm text-neutral-700 leading-relaxed">{product.description}</p>

            {product.fabricDetails && (
              <div className="p-4 bg-[#FAF9F6] border border-black/6 text-xs text-neutral-600 leading-relaxed">
                <span className="font-semibold text-[#0A0A0A]">Material & Craft:</span>{' '}
                {product.fabricDetails}
              </div>
            )}

            {/* Color Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.14em] text-neutral-500 font-semibold">
                  Colorway
                </span>
                <span className="font-medium text-[#0A0A0A]">{selectedColor}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                      selectedColor === color
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-black/15 bg-white text-neutral-700 hover:border-[#B8860B]'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.14em] text-neutral-500 font-semibold">
                  Size
                </span>
                <span className="text-neutral-500">True to Ethiopian & EU atelier fit</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[44px] px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                      selectedSize === size
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-black/15 bg-white text-neutral-700 hover:border-[#B8860B]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity & Primary Add Action */}
            <div className="flex items-stretch gap-3 pt-2">
              <div className="inline-flex items-center border border-black/15 bg-white">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3 py-3 text-neutral-600 hover:text-[#0A0A0A] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-3 text-sm font-medium tabular-nums">{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="px-3 py-3 text-neutral-600 hover:text-[#0A0A0A] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={handleAdd}
                className="flex-1 py-3.5 px-6 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-40"
              >
                {product.stock <= 0
                  ? 'Sold Out'
                  : addedFeedback
                    ? 'Added to Bag'
                    : 'Add to Bag'}
              </button>

              <button
                type="button"
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                onClick={() => onToggleWishlist(product.id)}
                className="px-4 border border-black/15 bg-white hover:border-[#B8860B] transition-colors cursor-pointer flex items-center justify-center"
              >
                <Heart
                  className={`w-4 h-4 ${isWishlisted ? 'fill-[#B8860B] text-[#B8860B]' : 'text-neutral-700'}`}
                />
              </button>
            </div>

            <div className="pt-4 border-t border-black/8 space-y-2.5 text-xs text-neutral-600">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-[#B8860B] shrink-0" />
                <span>Same-day Addis Ababa dispatch · Complimentary over 15,000 ETB</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#B8860B] shrink-0" />
                <span>Verified ETB checkout via Chapa, Telebirr, CBE Birr & Cash on Delivery</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews & Ratings */}
      <section className="border-t border-black/8 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
              Client Reviews
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A] mt-1">
              Ratings & Impressions
            </h2>
            <p className="text-sm text-neutral-600 mt-2 tabular-nums">
              {product.ratingAvg.toFixed(1)} out of 5 stars based on {product.reviewCount + productReviews.length} evaluations
            </p>
          </div>

          <form onSubmit={handleReviewSubmit} className="bg-white border border-black/8 p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#0A0A0A]">
              Share Your Fit & Fabric Review
            </h3>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= reviewRating ? 'fill-[#B8860B] text-[#B8860B]' : 'text-neutral-300'
                    }`}
                  />
                </button>
              ))}
            </div>

            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline (e.g. Crisp tailoring & luminous gold border)"
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />

            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Describe fabric feel, sizing, and delivery experience..."
              className="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-black/15 text-sm focus:outline-none focus:border-[#B8860B]"
            />

            {reviewError && <p className="text-xs text-red-700">{reviewError}</p>}
            {reviewSuccess && <p className="text-xs text-emerald-800">{reviewSuccess}</p>}

            <button
              type="submit"
              disabled={reviewBusy}
              className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer disabled:opacity-50"
            >
              {user ? (reviewBusy ? 'Publishing...' : 'Publish Review') : 'Sign In to Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {productReviews.length === 0 ? (
            <div className="bg-white border border-black/8 p-8 text-sm text-neutral-500">
              No reviews yet for this edition. Be the first verified client to share your experience.
            </div>
          ) : (
            productReviews.map((rev) => (
              <div key={rev.id} className="bg-white border border-black/8 p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1 text-[#B8860B]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-[#B8860B]" />
                    ))}
                  </div>
                  <span className="text-xs text-neutral-500">{formatShortDate(rev.createdAt)}</span>
                </div>
                <h4 className="font-serif text-lg font-semibold text-[#0A0A0A]">{rev.title}</h4>
                <p className="text-sm text-neutral-700 leading-relaxed">{rev.comment}</p>
                <p className="text-xs text-neutral-500 pt-1">
                  {rev.authorName} <span aria-hidden="true">·</span> Verified Client
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="border-t border-black/8 pt-14 space-y-8">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[#B8860B] font-semibold">
              Pair With
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#0A0A0A]">
              Complementary Pieces
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {relatedProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                isWishlisted={wishlistIds.includes(item.id)}
                onToggleWishlist={onToggleWishlist}
                onSelectProduct={onSelectProduct}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
