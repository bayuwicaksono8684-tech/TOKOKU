import { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { formatRupiah, getStockState } from '../lib/format';
import { Product } from '../types/tokoku';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  existingCartQty: number;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number) => void;
}

export function ProductDetailModal({
  product,
  existingCartQty,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

  if (!product) return null;

  const remainingAllowed = Math.max(0, product.stock - existingCartQty);
  const stockState = getStockState(product.stock, product.minStock);

  const handleConfirm = () => {
    if (remainingAllowed <= 0) return;
    onAddToCart(product, Math.min(qty, remainingAllowed));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#FAF9F6] rounded-xl border border-[#E6E4DD] overflow-hidden grid grid-cols-1 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:col-span-6 bg-[#F3F2EE] aspect-[4/3] md:aspect-auto md:min-h-[360px]">
          <ProductVisual
            name={product.name}
            sku={product.sku}
            weight={product.weight}
            category={product.category}
            imageUrl={product.imageUrl}
            imageKey={product.imageKey}
          />
        </div>

        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4">
              <h2
                id="pdp-title"
                className="font-display text-2xl font-semibold text-[#1C1B19] leading-tight"
              >
                {product.name}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail produk"
                className="p-1 text-[#63605A] hover:text-[#1C1B19] rounded-md cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 font-mono text-xl font-semibold text-[#1C1B19] tabular-nums">
              {formatRupiah(product.price)}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-[#63605A]">
              {product.description}
            </p>

            <dl className="mt-6 pt-4 border-t border-[#E6E4DD] grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#63605A]">Berat bersih</dt>
                <dd className="mt-0.5 font-medium text-[#1C1B19] tabular-nums">
                  {product.weight}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#63605A]">Status stok</dt>
                <dd
                  className={`mt-0.5 font-medium tabular-nums ${
                    stockState.tone === 'out'
                      ? 'text-[#B91C1C]'
                      : stockState.tone === 'low'
                        ? 'text-[#B45309]'
                        : 'text-[#0D9488]'
                  }`}
                >
                  {stockState.label} ({product.stock} unit)
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 flex items-center gap-3">
            {remainingAllowed > 0 ? (
              <>
                <div className="inline-flex items-center border border-[#E6E4DD] bg-white rounded-lg overflow-hidden shrink-0">
                  <button
                    type="button"
                    disabled={qty <= 1}
                    onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                    aria-label="Kurangi jumlah"
                    className="w-10 h-10 flex items-center justify-center text-[#1C1B19] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={qty >= remainingAllowed}
                    onClick={() => setQty((prev) => Math.min(remainingAllowed, prev + 1))}
                    aria-label="Tambah jumlah"
                    className="w-10 h-10 flex items-center justify-center text-[#1C1B19] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 h-10 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tambah · {formatRupiah(product.price * qty)}
                </button>
              </>
            ) : (
              <div className="w-full py-2.5 px-4 text-center text-sm font-medium text-[#B91C1C] bg-[#B91C1C]/8 rounded-lg">
                {product.stock <= 0
                  ? 'Stok sedang habis'
                  : 'Semua stok tersedia sudah ada di keranjang'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
