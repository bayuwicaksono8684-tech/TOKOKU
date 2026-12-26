import { useEffect, useState } from 'react';
import { IMAGE_KEY_TO_URL } from '../lib/seedData';
import { SnackCategory } from '../types/tokoku';

interface ProductVisualProps {
  name: string;
  sku: string;
  weight: string;
  category: SnackCategory;
  imageUrl: string;
  imageKey: string;
  className?: string;
}

const LEGACY_GENERIC_PATHS = new Set([
  '/src/assets/images/kantin_mie_cup_1798034452038.jpg',
  '/src/assets/images/kantin_mie_instan_1798034453135.jpg',
  '/src/assets/images/kantin_wafer_cokelat_1798034465928.jpg',
  '/src/assets/images/kantin_snack_gurih_1798034722003.jpg',
  '/src/assets/images/kantin_teh_kopi_botol_1798034454272.jpg',
  '/src/assets/images/kantin_kopi_sachet_1798034457796.jpg',
]);

export function resolveBestImageUrl(imageUrl: string, imageKey: string): string {
  const trimmed = (imageUrl || '').trim();
  const isLegacyLocalJpg =
    trimmed.startsWith('/assets/products/') && trimmed.endsWith('.jpg');
  const isLegacyGenJpg =
    trimmed.startsWith('/src/assets/images/prod_') && trimmed.endsWith('.jpg');

  // Automatically upgrade blank or legacy JPG paths to the new transparent front-facing PNG cutouts
  if (
    !trimmed ||
    LEGACY_GENERIC_PATHS.has(trimmed) ||
    isLegacyLocalJpg ||
    isLegacyGenJpg
  ) {
    return IMAGE_KEY_TO_URL[imageKey] || trimmed;
  }
  return trimmed;
}

export function ProductVisual({
  name,
  weight,
  category,
  imageUrl,
  imageKey,
  className = '',
}: ProductVisualProps) {
  const resolvedUrl = resolveBestImageUrl(imageUrl, imageKey);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <div className="w-full h-full bg-[#F4F7F6] flex items-center justify-center p-2.5 overflow-hidden">
        <img
          src={resolvedUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`max-w-full max-h-full w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(19,34,32,0.14)] transition-transform duration-200 ${className}`}
        />
      </div>
    );
  }

  // Clean fallback container if an image URL fails to load
  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center p-4 bg-[#E9EFED] text-center select-none ${className}`}
    >
      <p className="font-display text-sm font-semibold text-[#132220] leading-snug line-clamp-2">
        {name}
      </p>
      <p className="mt-1 text-[11px] text-[#526663] tabular-nums">
        {category} · {weight}
      </p>
    </div>
  );
}
