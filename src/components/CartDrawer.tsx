import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { CartItem } from '../types';
import { formatEtb } from '../lib/format';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: string, size: string, color: string, delta: number) => void;
  onRemoveItem: (productId: string, size: string, color: string) => void;
  onCheckout: () => void;
  onBrowseShop: () => void;
}

const FREE_SHIPPING_THRESHOLD = 15000;

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
  onBrowseShop,
}) => {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.priceEtb * item.quantity, 0);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 350;
  const total = subtotal + shipping;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <aside className="relative w-full max-w-md bg-[#FAF9F6] h-full flex flex-col shadow-2xl border-l border-black/10 z-10">
        <div className="px-6 py-5 border-b border-black/8 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#B8860B]" />
            <h2 className="font-serif text-2xl font-semibold text-[#0A0A0A]">
              Your Shopping Bag
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close shopping bag"
            onClick={onClose}
            className="p-2 text-neutral-500 hover:text-[#0A0A0A] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {subtotal > 0 && (
          <div className="px-6 py-3 bg-[#F3F1EC] border-b border-black/8 text-xs text-neutral-700">
            {remainingForFreeShipping === 0 ? (
              <span>You unlocked complimentary courier delivery (Burayu Dire & Addis Ababa).</span>
            ) : (
              <span>
                Add <strong className="tabular-nums">{formatEtb(remainingForFreeShipping)}</strong> more for complimentary courier delivery.
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <div className="w-12 h-12 bg-[#F3F1EC] flex items-center justify-center text-[#B8860B]">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="font-serif text-xl font-semibold text-[#0A0A0A]">Your bag is empty</p>
                <p className="text-sm text-neutral-500 max-w-xs">
                  Explore our Nike & Jordan sneakers, slim-fit jeans, trousers, jackets, shirts, watches, and men’s deodorants.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowseShop();
                }}
                className="px-5 py-2.5 bg-[#0A0A0A] text-white text-xs font-medium tracking-wide hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.product.id}-${item.size}-${item.color}`}
                className="flex gap-4 pb-5 border-b border-black/8"
              >
                <div className="w-20 h-24 bg-[#F3F1EC] shrink-0 overflow-hidden">
                  {item.product.images[0] ? (
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#E8E3D5]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-base font-semibold text-[#0A0A0A] truncate">
                        {item.product.name}
                      </h3>
                      <button
                        type="button"
                        aria-label={`Remove ${item.product.name}`}
                        onClick={() => onRemoveItem(item.product.id, item.size, item.color)}
                        className="text-neutral-400 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Size {item.size} <span aria-hidden="true">·</span> {item.color}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-black/15 bg-white">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => onUpdateQty(item.product.id, item.size, item.color, -1)}
                        className="p-1.5 text-neutral-600 hover:text-[#0A0A0A] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-medium tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => onUpdateQty(item.product.id, item.size, item.color, 1)}
                        className="p-1.5 text-neutral-600 hover:text-[#0A0A0A] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold text-[#0A0A0A] tabular-nums">
                      {formatEtb(item.product.priceEtb * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 bg-white border-t border-black/8 space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#0A0A0A]">{formatEtb(subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Delivery</span>
                <span className="tabular-nums font-medium text-[#0A0A0A]">
                  {shipping === 0 ? 'Complimentary' : formatEtb(shipping)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-black/8 text-base font-semibold text-[#0A0A0A]">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatEtb(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-3.5 bg-[#0A0A0A] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#B8860B] transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
