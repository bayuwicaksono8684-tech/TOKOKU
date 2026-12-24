import { useMemo, useState } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { CartItem, Product, SNACK_CATEGORIES, SnackCategory } from '../types/tokoku';
import { ProductVisual } from './ProductVisual';

interface StorefrontViewProps {
  products: Product[];
  loading: boolean;
  isPreviewCatalog: boolean;
  isAdmin: boolean;
  seeding: boolean;
  onSeedCatalog: () => void;
  cart: CartItem[];
  onAddToCart: (product: Product, qty?: number) => void;
  onUpdateCartQty: (productId: string, nextQty: number) => void;
  onSelectProduct: (product: Product) => void;
  onOpenInventory: () => void;
}

export function StorefrontView({
  products,
  loading,
  isPreviewCatalog,
  isAdmin,
  seeding,
  onSeedCatalog,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onSelectProduct,
  onOpenInventory,
}: StorefrontViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | SnackCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.productId, item.qty);
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!p.isActive) return false;
        if (selectedCategory !== 'Semua' && p.category !== selectedCategory) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sku.localeCompare(b.sku));
  }, [products, selectedCategory, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24">
      {/* Compact Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#526663] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari mie, snack, kopi, atau minuman..."
          aria-label="Cari produk snack"
          className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#D6E0DD] rounded-2xl text-[#132220] placeholder:text-[#526663]/75 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
        />
      </div>

      {/* Category Filter Row */}
      <div className="flex items-center gap-2 overflow-x-auto py-3.5 -mx-1 px-1">
        {(['Semua', ...SNACK_CATEGORIES] as const).map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`h-9 px-4 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-white border border-[#D6E0DD] text-[#526663] hover:text-[#132220]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Optional compact notice if Firestore catalog not initialized yet */}
      {isPreviewCatalog && (
        <div className="mb-4 px-4 py-3 bg-[#E9EFED] border border-[#D6E0DD] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#132220]">
            {isAdmin
              ? 'Mode pratinjau. Simpan 36 menu Kantin Kejujuran ke database agar stok & QRIS aktif penuh.'
              : 'Katalog pratinjau aktif (36 menu). Admin dapat menyimpan data awal di menu Stok.'}
          </p>
          {isAdmin ? (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedCatalog}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-xl hover:bg-[#0F766E] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {seeding ? 'Menyimpan...' : 'Simpan Data Awal'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenInventory}
              className="px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-white border border-[#D6E0DD] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Stok
            </button>
          )}
        </div>
      )}

      {/* App-style Product Grid (2 col mobile, 3 col tablet, 4 col desktop) */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-[#D6E0DD] p-2.5 animate-pulse">
              <div className="aspect-[4/3] rounded-xl bg-[#E9EFED]" />
              <div className="mt-3 h-4 w-4/5 bg-[#E9EFED] rounded" />
              <div className="mt-3 h-9 w-full bg-[#E9EFED] rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="mt-4 py-14 text-center bg-white border border-[#D6E0DD] rounded-2xl px-4">
          <p className="font-display text-base font-semibold text-[#132220]">
            Menu tidak ditemukan
          </p>
          <p className="mt-1 text-xs text-[#526663]">
            Coba kata kunci lain atau pilih kategori Semua.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('Semua');
              setSearchQuery('');
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-xl cursor-pointer"
          >
            Tampilkan semua
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {filteredProducts.map((product) => {
            const inCartQty = cartQtyMap.get(product.id) || 0;
            const isOut = product.stock <= 0;

            return (
              <article
                key={product.id}
                className="bg-white border border-[#D6E0DD] rounded-2xl overflow-hidden flex flex-col active:scale-[0.99] transition-transform"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="relative aspect-[4/3] w-full bg-[#E9EFED] text-left cursor-pointer overflow-hidden"
                >
                  <ProductVisual
                    name={product.name}
                    sku={product.sku}
                    weight={product.weight}
                    category={product.category}
                    imageUrl={product.imageUrl}
                    imageKey={product.imageKey}
                    className={isOut ? 'grayscale opacity-60' : ''}
                  />
                </button>

                <div className="p-3 sm:p-3.5 flex flex-col flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="text-left font-display text-sm sm:text-[15px] font-semibold text-[#132220] leading-snug line-clamp-2 cursor-pointer"
                  >
                    {product.name}
                  </button>

                  <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#0F766E] tabular-nums truncate">
                      {formatRupiah(product.price)}
                    </span>

                    {isOut ? (
                      <span className="text-[11px] font-semibold text-[#B91C1C] shrink-0">
                        Habis
                      </span>
                    ) : inCartQty > 0 ? (
                      <div className="inline-flex items-center bg-[#E9EFED] rounded-xl overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(product.id, inCartQty - 1)}
                          aria-label={`Kurangi ${product.name}`}
                          className="w-8 h-8 flex items-center justify-center text-[#132220] hover:bg-[#D6E0DD] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-semibold text-[#132220] tabular-nums">
                          {inCartQty}
                        </span>
                        <button
                          type="button"
                          disabled={inCartQty >= product.stock}
                          onClick={() => onUpdateCartQty(product.id, inCartQty + 1)}
                          aria-label={`Tambah ${product.name}`}
                          className="w-8 h-8 flex items-center justify-center text-[#132220] hover:bg-[#D6E0DD] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddToCart(product, 1)}
                        aria-label={`Tambah ${product.name} ke keranjang`}
                        className="w-9 h-9 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
