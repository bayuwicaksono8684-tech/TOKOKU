import { ClipboardList, Package, ShoppingBag, Store } from 'lucide-react';

export type AppTab = 'etalase' | 'pesanan' | 'inventory';

interface AppChromeProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  cartCount: number;
  onOpenCart: () => void;
}

const TAB_TITLE: Record<AppTab, string> = {
  etalase: 'Kantin Kejujuran',
  pesanan: 'Pesanan QRIS',
  inventory: 'Stok & Inventory',
};

export function AppTopHeader({ activeTab, cartCount, onOpenCart }: Pick<AppChromeProps, 'activeTab' | 'cartCount' | 'onOpenCart'>) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-[#0D9488] text-white shadow-sm">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center p-1 overflow-hidden shrink-0">
            <img
              src="/assets/aistudio/IMG_20261224_054416_93953a0b.png"
              alt="Logo Tokoku"
              draggable={false}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="font-display text-sm font-bold tracking-wide truncate">
              Tokoku
            </p>
            <p className="text-[11px] text-white/85 truncate">
              {TAB_TITLE[activeTab]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCart}
          aria-label={`Buka keranjang (${cartCount} item)`}
          className="relative inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 active:scale-[0.98] transition-all text-sm font-semibold text-white shrink-0 cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{cartCount}</span>
        </button>
      </div>
    </header>
  );
}

export function AppBottomNav({ activeTab, onSelectTab, cartCount, onOpenCart }: AppChromeProps) {
  return (
    <nav
      aria-label="Menu utama aplikasi"
      className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#D6E0DD]"
    >
      <div className="max-w-lg mx-auto h-full grid grid-cols-4 items-center px-2">
        <button
          type="button"
          onClick={() => onSelectTab('etalase')}
          className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] transition-colors cursor-pointer ${
            activeTab === 'etalase'
              ? 'text-[#0D9488] font-semibold'
              : 'text-[#526663] hover:text-[#132220] font-medium'
          }`}
        >
          <Store className="w-5 h-5" strokeWidth={activeTab === 'etalase' ? 2.4 : 1.8} aria-hidden="true" />
          <span>Menu</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#526663] hover:text-[#0D9488] transition-colors cursor-pointer"
        >
          <span className="relative">
            <ShoppingBag className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0D9488] text-white font-mono text-[10px] font-semibold leading-4 text-center tabular-nums">
                {cartCount}
              </span>
            )}
          </span>
          <span>Keranjang</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('pesanan')}
          className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] transition-colors cursor-pointer ${
            activeTab === 'pesanan'
              ? 'text-[#0D9488] font-semibold'
              : 'text-[#526663] hover:text-[#132220] font-medium'
          }`}
        >
          <ClipboardList className="w-5 h-5" strokeWidth={activeTab === 'pesanan' ? 2.4 : 1.8} aria-hidden="true" />
          <span>Pesanan</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('inventory')}
          className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] transition-colors cursor-pointer ${
            activeTab === 'inventory'
              ? 'text-[#0D9488] font-semibold'
              : 'text-[#526663] hover:text-[#132220] font-medium'
          }`}
        >
          <Package className="w-5 h-5" strokeWidth={activeTab === 'inventory' ? 2.4 : 1.8} aria-hidden="true" />
          <span>Stok</span>
        </button>
      </div>
    </nav>
  );
}
