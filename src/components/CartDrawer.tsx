import { Minus, Plus, Trash2, X } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { CartItem } from '../types/tokoku';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemove: (productId: string) => void;
  onProceedCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemove,
  onProceedCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang belanja"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#FAF9F6] border-l border-[#E6E4DD] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 h-16 border-b border-[#E6E4DD] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
              Keranjang
            </h2>
            <p className="text-xs text-[#63605A] tabular-nums">
              {totalQty} unit dipilih
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="p-2 text-[#63605A] hover:text-[#1C1B19] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="py-20 text-center">
              <p className="font-display text-lg font-semibold text-[#1C1B19]">
                Keranjang masih kosong
              </p>
              <p className="mt-1 text-sm text-[#63605A]">
                Tambahkan cemilan dari etalase untuk melanjutkan ke pembayaran QRIS.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 px-4 py-2 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
              >
                Pilih snack
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6E4DD]">
              {items.map((item) => (
                <li key={item.productId} className="py-4 flex gap-4">
                  <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F3F2EE] border border-[#E6E4DD] shrink-0">
                    <ProductVisual
                      name={item.name}
                      sku={item.sku}
                      weight={item.weight}
                      category={item.category}
                      imageUrl={item.imageUrl}
                      imageKey={item.imageKey}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-sm font-semibold text-[#1C1B19] leading-snug line-clamp-2">
                        {item.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => onRemove(item.productId)}
                        aria-label={`Hapus ${item.name}`}
                        className="p-1 text-[#63605A] hover:text-[#B91C1C] transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-[#63605A] tabular-nums">
                      {item.weight} · {formatRupiah(item.price)}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-[#E6E4DD] bg-white rounded-lg overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.qty - 1)}
                          aria-label={`Kurangi ${item.name}`}
                          className="w-7 h-7 flex items-center justify-center text-[#1C1B19] hover:bg-[#F3F2EE] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          disabled={item.qty >= item.maxStock}
                          onClick={() => onUpdateQty(item.productId, item.qty + 1)}
                          aria-label={`Tambah ${item.name}`}
                          className="w-7 h-7 flex items-center justify-center text-[#1C1B19] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#1C1B19] tabular-nums">
                        {formatRupiah(item.price * item.qty)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E6E4DD] bg-white">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-[#63605A]">Total pembayaran</span>
              <span className="font-mono text-xl font-semibold text-[#1C1B19] tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#63605A]">
              Kode QRIS dinamis akan dibuat otomatis sesuai total tagihan ini.
            </p>
            <button
              type="button"
              onClick={onProceedCheckout}
              className="mt-4 w-full py-3 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
            >
              Bayar dengan QRIS
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
