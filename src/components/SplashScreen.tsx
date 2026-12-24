import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
}

export function SplashScreen({ onFinish, durationMs = 1500 }: SplashScreenProps) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, durationMs);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs + 300);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, onFinish]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat Informa Cinere"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0D9488] text-white transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Kantin Kejujuran Informa Living Plaza Cinere logo */}
      <div className="flex flex-col items-center justify-center px-6 select-none">
        <img
          src="/assets/kantin-kejujuran-logo.png"
          alt="Kantin Kejujuran Informa Living Plaza Cinere"
          draggable={false}
          className="w-full max-w-[330px] sm:max-w-[420px] h-auto object-contain drop-shadow-[0_14px_28px_rgba(0,0,0,0.18)]"
        />
      </div>

      {/* Minimal loading progress bar timed to 1.5s */}
      <div className="absolute bottom-14 w-36 h-1 rounded-full bg-white/25 overflow-hidden">
        <div
          className="h-full bg-white rounded-full origin-left animate-[splashProgress_1.5s_linear_forwards]"
        />
      </div>
    </div>
  );
}
