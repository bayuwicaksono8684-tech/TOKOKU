import { type CSSProperties, useEffect, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { Product } from '../types/tokoku';
import { resolveBestImageUrl } from './ProductVisual';

export type PosterThemeId =
  | 'flash_red'
  | 'tosca_electric'
  | 'amber_pop'
  | 'coral_sunset'
  | 'navy_tokoku'
  | 'awning_market';

export const POSTER_THEME_IDS: PosterThemeId[] = [
  'flash_red',
  'tosca_electric',
  'amber_pop',
  'coral_sunset',
  'navy_tokoku',
  'awning_market',
];

const LAST_PRODUCT_KEY = 'tokoku_last_promo_product_id';
const LAST_THEME_KEY = 'tokoku_last_promo_theme_id';

export function pickRandomPromoSelection(products: Product[]): {
  product: Product;
  theme: PosterThemeId;
} | null {
  const available = products.filter((p) => p.isActive !== false && p.stock > 0);
  if (available.length === 0) return null;

  let lastProductId = '';
  let lastThemeId = '';
  try {
    lastProductId = window.localStorage.getItem(LAST_PRODUCT_KEY) || '';
    lastThemeId = window.localStorage.getItem(LAST_THEME_KEY) || '';
  } catch {
    // Ignore storage access errors in restricted webviews
  }

  const productPool =
    available.length > 1
      ? available.filter((p) => p.id !== lastProductId)
      : available;
  const product = productPool[Math.floor(Math.random() * productPool.length)];

  const themePool =
    POSTER_THEME_IDS.length > 1
      ? POSTER_THEME_IDS.filter((t) => t !== lastThemeId)
      : POSTER_THEME_IDS;
  const theme = themePool[Math.floor(Math.random() * themePool.length)];

  try {
    window.localStorage.setItem(LAST_PRODUCT_KEY, product.id);
    window.localStorage.setItem(LAST_THEME_KEY, theme);
  } catch {
    // Ignore storage access errors
  }

  return { product, theme };
}

function SparkleStar({
  className = '',
  fill = '#FFFFFF',
  stroke = '#DC2626',
  delay = '0s',
}: {
  className?: string;
  fill?: string;
  stroke?: string;
  delay?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      aria-hidden="true"
      style={{ animationDelay: delay }}
      className={`pointer-events-none animate-[promoSparkle_2.2s_ease-in-out_infinite] ${className}`}
    >
      <path
        d="M18 1.5C19.6 10.7 25.3 16.4 34.5 18C25.3 19.6 19.6 25.3 18 34.5C16.4 25.3 10.7 19.6 1.5 18C10.7 16.4 16.4 10.7 18 1.5Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface ThemeVisualConfig {
  eyebrow: string;
  subline: string;
  cta: string;
  floatTilt: string;
  floatTiltAlt: string;
}

const THEME_CONFIG: Record<PosterThemeId, ThemeVisualConfig> = {
  flash_red: {
    eyebrow: 'REKOMENDASI',
    subline: 'SPESIAL HARI INI',
    cta: 'BELI SEKARANG',
    floatTilt: '-6deg',
    floatTiltAlt: '-2deg',
  },
  tosca_electric: {
    eyebrow: 'PILIHAN SEGAR',
    subline: 'SIAP AMBIL · QRIS',
    cta: 'PESAN SEKARANG',
    floatTilt: '5deg',
    floatTiltAlt: '1deg',
  },
  amber_pop: {
    eyebrow: 'CEMILAN FAVORIT',
    subline: 'LANGSUNG CHECKOUT',
    cta: 'AMBIL SEKARANG',
    floatTilt: '-5deg',
    floatTiltAlt: '0deg',
  },
  coral_sunset: {
    eyebrow: 'NGEMIL YUK!',
    subline: 'KANTIN KEJUJURAN',
    cta: 'CHECKOUT SEKARANG',
    floatTilt: '6deg',
    floatTiltAlt: '2deg',
  },
  navy_tokoku: {
    eyebrow: 'SOROTAN MENU',
    subline: 'BAYAR PRAKTIS QRIS',
    cta: 'BAYAR SEKARANG',
    floatTilt: '-4deg',
    floatTiltAlt: '1deg',
  },
  awning_market: {
    eyebrow: 'TOKO BUKA!',
    subline: 'INFORMA CINERE',
    cta: 'BELI SEKARANG',
    floatTilt: '4deg',
    floatTiltAlt: '-1deg',
  },
};

interface PromoPopupModalProps {
  open: boolean;
  product: Product | null;
  theme: PosterThemeId;
  onClose: () => void;
  onBuyNow: (product: Product) => void;
}

export function PromoPopupModal({
  open,
  product,
  theme,
  onClose,
  onBuyNow,
}: PromoPopupModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const imageUrl = product
    ? resolveBestImageUrl(product.imageUrl, product.imageKey)
    : '';

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !product) return null;

  const cfg = THEME_CONFIG[theme];
  const priceText = formatRupiah(product.price);
  const stockNote =
    product.stock <= 5
      ? `SISA ${product.stock} PCS · BAYAR QRIS`
      : 'STOK TERSEDIA · BAYAR QRIS';

  const floatStyle = {
    '--promo-tilt': cfg.floatTilt,
    '--promo-tilt-alt': cfg.floatTiltAlt,
  } as CSSProperties;

  const productImage =
    imageUrl && !imgFailed ? (
      <img
        src={imageUrl}
        alt={product.name}
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={floatStyle}
        className="w-44 h-44 sm:w-48 sm:h-48 object-contain select-none drop-shadow-[0_18px_22px_rgba(11,29,58,0.34)] animate-[promoFloat_3.2s_ease-in-out_infinite]"
      />
    ) : (
      <div className="w-36 h-36 rounded-2xl bg-white/95 border-2 border-[#0B1D3A]/15 flex items-center justify-center p-4 text-center shadow-lg">
        <span className="font-display text-base font-bold text-[#132220] leading-snug">
          {product.name}
        </span>
      </div>
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Rekomendasi ${product.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-5 bg-black/60 backdrop-blur-[2px] animate-[promoBackdropIn_0.22s_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[330px] sm:max-w-[356px] animate-[promoPosterPop_0.38s_cubic-bezier(0.22,1.2,0.36,1)]"
      >
        {/* Prominent floating close button at top-right corner */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup popup promosi"
          className="absolute -top-4 -right-3 z-40 w-10 h-10 rounded-full bg-white text-[#132220] border-2 border-[#E2E8F0] shadow-[0_6px_18px_rgba(0,0,0,0.28)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <X className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
        </button>

        {/* Entire poster is clickable to jump straight to payment for this product */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onBuyNow(product)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onBuyNow(product);
            }
          }}
          className="relative block w-full text-center cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-white/80 rounded-3xl select-none group"
        >
          {/* THEME 1: FLASH DROP MERAH-EMAS (Shopee-inspired energetic poster) */}
          {theme === 'flash_red' && (
            <div className="relative pt-5 pb-6">
              {/* Tilted light backing card for 3D poster depth */}
              <div
                aria-hidden="true"
                className="absolute inset-x-1 top-8 bottom-6 rounded-2xl bg-[#F4F2EE] border-2 border-white shadow-[0_24px_48px_rgba(0,0,0,0.42)] -rotate-2"
              />

              {/* Main vibrant red burst poster */}
              <div className="relative mx-2.5 rounded-2xl bg-[radial-gradient(circle_at_50%_42%,#FF6B1A_0%,#DC2626_58%,#991B1B_100%)] border-[3px] border-white/90 shadow-[0_18px_36px_rgba(127,29,29,0.5)] px-4 pt-12 pb-10 overflow-visible">
                {/* Overlapping tilted top headline ribbon */}
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-[92%] z-20">
                  <div className="inline-block px-4 py-1.5 bg-[#DC2626] border-2 border-white rounded-xl shadow-[0_6px_0_#7F1D1D] -rotate-2">
                    <span className="block font-display text-[22px] sm:text-[24px] font-extrabold tracking-tight text-white leading-none drop-shadow-[0_2px_0_#7F1D1D]">
                      {cfg.eyebrow}
                    </span>
                  </div>
                  <div className="-mt-1.5 inline-block px-3 py-0.5 bg-[#0B1D3A] border border-white/80 rounded-md rotate-1 shadow-md">
                    <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#FEF08A]">
                      {cfg.subline}
                    </span>
                  </div>
                </div>

                {/* Decorative sparkle stars */}
                <SparkleStar
                  className="absolute top-3 -left-4 w-9 h-9 z-30"
                  fill="#FFF7ED"
                  stroke="#DC2626"
                />
                <SparkleStar
                  className="absolute top-4 -right-3 w-8 h-8 z-30"
                  fill="#FEF08A"
                  stroke="#B91C1C"
                  delay="0.5s"
                />
                <SparkleStar
                  className="absolute bottom-10 -left-3 w-7 h-7 z-30"
                  fill="#FFFFFF"
                  stroke="#EA580C"
                  delay="1s"
                />
                <SparkleStar
                  className="absolute -bottom-3 -right-2 w-8 h-8 z-30"
                  fill="#FEF08A"
                  stroke="#991B1B"
                  delay="0.3s"
                />

                {/* Tilted floating discount-style tag */}
                <div className="absolute top-16 -left-3 z-30 -rotate-12 bg-white border-2 border-[#EA580C] rounded-lg px-2 py-1 shadow-md">
                  <span className="block text-[9px] font-extrabold leading-none text-[#DC2626] tracking-wide">
                    TOKOKU
                  </span>
                  <span className="block text-[8px] font-bold leading-tight text-[#0B1D3A]">
                    FAVORIT
                  </span>
                </div>

                {/* Product spotlight */}
                <div className="relative z-10 flex items-center justify-center my-1">
                  <div
                    aria-hidden="true"
                    className="absolute w-40 h-40 rounded-full bg-[#FEF08A]/35 blur-md"
                  />
                  {productImage}
                </div>

                {/* Bold stacked product name & 3D price badge */}
                <div className="relative z-20 -mt-1 space-y-2">
                  <h3 className="font-display text-[22px] sm:text-[24px] font-extrabold text-white leading-[1.1] tracking-tight drop-shadow-[0_3px_0_#7F1D1D] line-clamp-2">
                    {product.name}
                  </h3>
                  <div className="inline-flex items-center justify-center px-5 py-1.5 bg-[#0B1D3A] border-2 border-[#FEF08A] rounded-xl shadow-[0_5px_0_#7F1D1D] -rotate-2">
                    <span className="font-display text-[28px] sm:text-[31px] font-extrabold text-[#FEF08A] leading-none tabular-nums tracking-tight">
                      {priceText}
                    </span>
                  </div>
                  <div className="pt-0.5">
                    <span className="inline-block px-3.5 py-1 bg-[#FEF9C3] text-[#991B1B] font-extrabold text-[11px] tracking-wider rounded-md -rotate-1 shadow">
                      {stockNote}
                    </span>
                  </div>
                </div>
              </div>

              {/* Overlapping bottom CTA button */}
              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[82%]">
                <div className="w-full py-3 px-4 bg-[#DC2626] group-hover:bg-[#B91C1C] border-2 border-white rounded-xl shadow-[0_7px_0_#7F1D1D,0_14px_24px_rgba(0,0,0,0.35)] flex items-center justify-center gap-1 text-white font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* THEME 2: SEGAR TOSCA ELECTRIC (Sunburst teal + bright yellow/orange) */}
          {theme === 'tosca_electric' && (
            <div className="relative pt-4 pb-6">
              <div
                style={{
                  backgroundImage:
                    'repeating-conic-gradient(from 0deg at 50% 42%, #007A6F 0deg 15deg, #0D9488 15deg 30deg)',
                }}
                className="relative rounded-[28px] border-[4px] border-[#FEF08A] shadow-[0_24px_48px_rgba(0,0,0,0.45)] px-5 pt-10 pb-11 overflow-hidden"
              >
                {/* Slanted yellow header ribbon */}
                <div className="relative z-20 -mt-3 mb-2 inline-block px-4 py-1.5 bg-[#FEF08A] text-[#0B1D3A] rounded-lg shadow-[0_4px_0_#064E3B] -rotate-2">
                  <span className="font-display text-sm font-extrabold tracking-wider">
                    {cfg.eyebrow}
                  </span>
                </div>

                <SparkleStar
                  className="absolute top-6 left-4 w-7 h-7 z-20"
                  fill="#FEF08A"
                  stroke="#005A52"
                />
                <SparkleStar
                  className="absolute top-14 right-4 w-6 h-6 z-20"
                  fill="#FFFFFF"
                  stroke="#0D9488"
                  delay="0.6s"
                />

                {/* White circular spotlight holding product */}
                <div className="relative z-10 mx-auto my-2 w-48 h-48 sm:w-52 sm:h-52 rounded-full bg-white shadow-[0_0_0_8px_rgba(255,255,255,0.22),0_16px_30px_rgba(0,0,0,0.28)] flex items-center justify-center p-2">
                  {productImage}
                </div>

                <div className="relative z-20 mt-3 space-y-2">
                  <h3 className="font-display text-[22px] sm:text-[24px] font-extrabold text-white leading-tight drop-shadow-[0_2px_0_#064E3B] line-clamp-2">
                    {product.name}
                  </h3>
                  <div className="inline-block px-5 py-1.5 bg-white border-2 border-[#0B1D3A] rounded-xl shadow-[0_5px_0_#0B1D3A] rotate-1">
                    <span className="font-display text-[27px] sm:text-[30px] font-extrabold text-[#EA580C] tabular-nums leading-none">
                      {priceText}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#CCFBF1] pt-0.5">
                    {stockNote}
                  </p>
                </div>
              </div>

              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[84%]">
                <div className="w-full py-3 px-4 bg-[#FF6A00] group-hover:bg-[#EA580C] border-[3px] border-white rounded-full shadow-[0_7px_0_#9A3412,0_14px_24px_rgba(0,0,0,0.34)] flex items-center justify-center gap-1 text-white font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* THEME 3: KUNING CERIA POP (Bold amber poster + crisp navy neo-frame) */}
          {theme === 'amber_pop' && (
            <div className="relative pt-6 pb-6">
              {/* Hard offset navy card shadow */}
              <div
                aria-hidden="true"
                className="absolute inset-x-3 top-9 bottom-7 rounded-2xl bg-[#0B1D3A] translate-x-2 translate-y-2"
              />

              <div className="relative mx-2 rounded-2xl bg-[linear-gradient(160deg,#FDE047_0%,#FBBF24_60%,#F59E0B_100%)] border-[3.5px] border-[#0B1D3A] px-5 pt-10 pb-11 overflow-visible">
                {/* Navy header arch bar */}
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 px-5 py-1.5 bg-[#0B1D3A] text-[#FDE047] rounded-xl border-2 border-white shadow-md whitespace-nowrap rotate-1">
                  <span className="font-display text-sm font-extrabold tracking-[0.08em]">
                    {cfg.eyebrow}
                  </span>
                </div>

                {/* Tilted orange mini ribbon */}
                <div className="absolute top-5 -left-2 z-20 px-2.5 py-0.5 bg-[#FF6A00] text-white font-mono text-[9px] font-bold tracking-widest rounded -rotate-12 border border-[#0B1D3A]">
                  TOKOKU
                </div>

                <SparkleStar
                  className="absolute top-6 right-3 w-8 h-8 z-20"
                  fill="#FFFFFF"
                  stroke="#0B1D3A"
                />

                {/* Packshot popping forward */}
                <div className="relative z-10 flex items-center justify-center my-1">
                  <div
                    aria-hidden="true"
                    className="absolute w-44 h-44 rounded-full bg-white/55 border-2 border-dashed border-[#0B1D3A]/35"
                  />
                  {productImage}
                </div>

                <div className="relative z-20 mt-2 space-y-2">
                  <h3 className="font-display text-[22px] sm:text-[24px] font-extrabold text-[#0B1D3A] leading-tight line-clamp-2">
                    {product.name}
                  </h3>
                  <div className="inline-block px-5 py-1.5 bg-[#0B1D3A] rounded-xl -rotate-1 shadow-[4px_4px_0_#FF6A00]">
                    <span className="font-display text-[28px] sm:text-[31px] font-extrabold text-white tabular-nums leading-none">
                      {priceText}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] font-bold tracking-[0.12em] text-[#0B1D3A]/85 pt-0.5">
                    {stockNote}
                  </p>
                </div>
              </div>

              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[82%]">
                <div className="w-full py-3 px-4 bg-[#FF6A00] group-hover:bg-[#EA580C] border-[3px] border-[#0B1D3A] rounded-xl shadow-[0_6px_0_#0B1D3A,0_14px_24px_rgba(0,0,0,0.28)] flex items-center justify-center gap-1 text-white font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* THEME 4: SUNSET CORAL TICKET (Warm coral/tangerine + cream coupon card) */}
          {theme === 'coral_sunset' && (
            <div className="relative pt-5 pb-6">
              <div className="relative mx-2 rounded-[26px] bg-[linear-gradient(145deg,#FB7185_0%,#F97316_58%,#EA580C_100%)] border-[3px] border-white shadow-[0_24px_48px_rgba(0,0,0,0.42)] px-4 pt-9 pb-11 overflow-visible">
                {/* Side ticket notches */}
                <span
                  aria-hidden="true"
                  className="absolute top-[52%] -left-3 w-6 h-6 rounded-full bg-black/55"
                />
                <span
                  aria-hidden="true"
                  className="absolute top-[52%] -right-3 w-6 h-6 rounded-full bg-black/55"
                />

                <SparkleStar
                  className="absolute -top-3 left-5 w-9 h-9 z-30"
                  fill="#FEF08A"
                  stroke="#9F1239"
                />
                <SparkleStar
                  className="absolute bottom-14 -right-3 w-7 h-7 z-30"
                  fill="#FFFFFF"
                  stroke="#EA580C"
                  delay="0.8s"
                />

                {/* Headline */}
                <p className="relative z-20 font-display text-[26px] sm:text-[28px] font-extrabold italic tracking-tight text-white drop-shadow-[0_3px_0_#9F1239] leading-none">
                  {cfg.eyebrow}
                </p>
                <p className="mt-1 font-mono text-[10px] font-bold tracking-[0.2em] text-[#FEF9C3]">
                  {cfg.subline}
                </p>

                {/* Cream coupon stage */}
                <div className="relative z-10 mt-3 rounded-2xl bg-[#FFF7ED] border-2 border-dashed border-[#FB7185] px-3 py-3 shadow-inner">
                  <div className="flex items-center justify-center">
                    {productImage}
                  </div>
                  <h3 className="mt-1 font-display text-[20px] sm:text-[22px] font-extrabold text-[#1E1B4B] leading-tight line-clamp-2">
                    {product.name}
                  </h3>
                  <div className="mt-2 inline-flex items-center gap-2 px-4 py-1.5 bg-[#BE123C] rounded-full shadow-md">
                    <span className="font-display text-[24px] font-extrabold text-white tabular-nums leading-none">
                      {priceText}
                    </span>
                  </div>
                </div>

                <p className="mt-2 font-mono text-[10px] font-bold tracking-[0.14em] text-white/95">
                  {stockNote}
                </p>
              </div>

              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[84%]">
                <div className="w-full py-3 px-4 bg-[#0B1D3A] group-hover:bg-[#1E293B] border-2 border-[#FEF08A] rounded-xl shadow-[0_7px_0_#020617,0_14px_24px_rgba(0,0,0,0.36)] flex items-center justify-center gap-1 text-[#FEF08A] font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* THEME 5: NAVY TOKOKU NEON (Midnight navy + orange & teal double border) */}
          {theme === 'navy_tokoku' && (
            <div className="relative pt-4 pb-6">
              <div className="relative mx-2 rounded-[26px] bg-[radial-gradient(circle_at_50%_40%,#134E4A_0%,#0B1D3A_62%,#060F1E_100%)] border-[3px] border-[#FF6A00] shadow-[0_0_0_4px_rgba(13,148,136,0.45),0_26px_50px_rgba(0,0,0,0.52)] px-5 pt-9 pb-11 overflow-visible">
                {/* Split Tokoku-style top label */}
                <div className="relative z-20 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 border border-[#FF6A00]/60">
                  <span className="font-display text-xs font-extrabold tracking-[0.14em] text-white">
                    TOKO
                  </span>
                  <span className="font-display text-xs font-extrabold tracking-[0.14em] text-[#FF6A00] -ml-1.5">
                    KU
                  </span>
                  <span className="h-3 w-px bg-white/30" />
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[#5EEAD4]">
                    {cfg.eyebrow}
                  </span>
                </div>

                <SparkleStar
                  className="absolute top-12 left-4 w-7 h-7 z-20"
                  fill="#5EEAD4"
                  stroke="#0B1D3A"
                />
                <SparkleStar
                  className="absolute top-8 right-4 w-8 h-8 z-20"
                  fill="#FF6A00"
                  stroke="#FFFFFF"
                  delay="0.4s"
                />

                {/* Glowing spotlight ring */}
                <div className="relative z-10 mx-auto my-3 flex items-center justify-center">
                  <div
                    aria-hidden="true"
                    className="absolute w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(94,234,212,0.38)_0%,rgba(255,106,0,0.08)_60%,transparent_75%)] border border-[#5EEAD4]/40"
                  />
                  {productImage}
                </div>

                <div className="relative z-20 space-y-2">
                  <h3 className="font-display text-[22px] sm:text-[24px] font-extrabold text-white leading-tight line-clamp-2">
                    {product.name}
                  </h3>
                  <div className="inline-flex items-center px-5 py-1.5 rounded-xl bg-[#FF6A00] shadow-[0_5px_0_#9A3412]">
                    <span className="font-display text-[28px] sm:text-[31px] font-extrabold text-white tabular-nums leading-none">
                      {priceText}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] font-semibold tracking-[0.15em] text-[#99F6E4] pt-0.5">
                    {stockNote}
                  </p>
                </div>
              </div>

              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[82%]">
                <div className="w-full py-3 px-4 bg-[#0D9488] group-hover:bg-[#0F766E] border-2 border-[#99F6E4] rounded-xl shadow-[0_7px_0_#064E3B,0_14px_24px_rgba(0,0,0,0.42)] flex items-center justify-center gap-1 text-white font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* THEME 6: AWNING MARKET (Tokoku striped orange-white storefront awning!) */}
          {theme === 'awning_market' && (
            <div className="relative pt-3 pb-6">
              <div className="relative mx-2 rounded-b-[26px] rounded-t-[20px] bg-white border-[3px] border-[#007A6F] shadow-[0_24px_48px_rgba(0,0,0,0.4)] overflow-hidden pb-10">
                {/* Striped Tokoku storefront awning header */}
                <div className="relative">
                  <div
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(90deg, #FF6A00 0px, #FF6A00 28px, #FFFFFF 28px, #FFFFFF 56px)',
                    }}
                    className="h-11 w-full border-b-2 border-[#EA580C]/30 flex items-center justify-center"
                  >
                    <span className="px-4 py-0.5 bg-[#007A6F] text-white font-display text-xs font-extrabold tracking-[0.14em] rounded-full shadow-md border border-white">
                      {cfg.eyebrow}
                    </span>
                  </div>
                  {/* Scalloped awning bottom edge */}
                  <div className="flex w-full -mt-1.5" aria-hidden="true">
                    {Array.from({ length: 12 }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`flex-1 h-4 rounded-b-full ${
                          idx % 2 === 0 ? 'bg-[#FF6A00]' : 'bg-white border-b border-x border-[#E2E8F0]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="px-5 pt-3">
                  <p className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#007A6F]">
                    TOKOKU · {cfg.subline}
                  </p>

                  {/* Pale mint oval stage */}
                  <div className="relative mx-auto my-2 flex items-center justify-center">
                    <div
                      aria-hidden="true"
                      className="absolute w-48 h-36 rounded-full bg-[#E6F4F1] border-2 border-[#CCFBF1]"
                    />
                    {productImage}
                  </div>

                  <h3 className="relative z-20 font-display text-[22px] sm:text-[24px] font-extrabold text-[#0B1D3A] leading-tight line-clamp-2">
                    {product.name}
                  </h3>

                  <div className="mt-2.5 inline-flex items-center px-5 py-1.5 bg-[#FF6A00] rounded-xl -rotate-1 shadow-[0_5px_0_#C2410C]">
                    <span className="font-display text-[28px] sm:text-[31px] font-extrabold text-white tabular-nums leading-none">
                      {priceText}
                    </span>
                  </div>

                  <p className="mt-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#526663]">
                    {stockNote}
                  </p>
                </div>
              </div>

              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-30 w-[82%]">
                <div className="w-full py-3 px-4 bg-[#007A6F] group-hover:bg-[#0F766E] border-[3px] border-white rounded-xl shadow-[0_7px_0_#064E3B,0_14px_24px_rgba(0,0,0,0.3)] flex items-center justify-center gap-1 text-white font-display font-extrabold text-base tracking-wide transition-transform group-hover:scale-[1.03] group-active:translate-y-0.5">
                  <span>{cfg.cta}</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
