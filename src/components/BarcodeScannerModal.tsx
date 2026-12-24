import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  Check,
  Copy,
  ImageUp,
  Plus,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  X,
} from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { ParsedQris, parseQrisPayload } from '../lib/qris';
import { Product } from '../types/tokoku';

export interface ScanOutcome {
  raw: string;
  formatLabel: string;
  kind: 'order_match' | 'qris' | 'product' | 'generic';
  parsedQris?: ParsedQris | null;
  matchedProduct?: Product | null;
}

interface BarcodeScannerModalProps {
  open: boolean;
  products: Product[];
  allowAddProduct?: boolean;
  expectedOrderRef?: string;
  expectedOrderNumber?: string;
  expectedQrisPayload?: string;
  onClose: () => void;
  onAddProduct?: (product: Product) => void;
  onScanAccepted?: (outcome: ScanOutcome) => void;
  onConfirmMatchedOrder?: () => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
];

function classifyScan(
  raw: string,
  formatLabel: string,
  products: Product[],
  expectedOrderRef?: string,
  expectedOrderNumber?: string,
  expectedQrisPayload?: string,
): ScanOutcome {
  const value = raw.trim();
  const normalized = value.toLowerCase();

  // 1. Check exact match against the active order's QRIS payload / order number / payment ref
  const isOrderMatch =
    (Boolean(expectedQrisPayload) && value === expectedQrisPayload) ||
    (Boolean(expectedOrderRef) && normalized.includes(expectedOrderRef!.toLowerCase())) ||
    (Boolean(expectedOrderNumber) && normalized.includes(expectedOrderNumber!.toLowerCase()));

  if (isOrderMatch) {
    return {
      raw: value,
      formatLabel,
      kind: 'order_match',
      parsedQris: parseQrisPayload(value),
    };
  }

  // 2. Check valid EMVCo / ASPI QRIS payload
  const parsedQris = parseQrisPayload(value);
  if (parsedQris) {
    return {
      raw: value,
      formatLabel,
      kind: 'qris',
      parsedQris,
    };
  }

  // 3. Check product catalog match by SKU or ID
  const matchedProduct =
    products.find(
      (p) =>
        p.sku.toLowerCase() === normalized ||
        p.id.toLowerCase() === normalized ||
        p.name.toLowerCase() === normalized,
    ) || null;

  if (matchedProduct) {
    return {
      raw: value,
      formatLabel,
      kind: 'product',
      matchedProduct,
    };
  }

  return {
    raw: value,
    formatLabel,
    kind: 'generic',
  };
}

export function BarcodeScannerModal({
  open,
  products,
  allowAddProduct = false,
  expectedOrderRef,
  expectedOrderNumber,
  expectedQrisPayload,
  onClose,
  onAddProduct,
  onScanAccepted,
  onConfirmMatchedOrder,
}: BarcodeScannerModalProps) {
  const reactId = useId().replace(/:/g, '');
  const readerId = `tokoku-scanner-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handlingRef = useRef(false);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [activeCameraIdx, setActiveCameraIdx] = useState(0);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [copied, setCopied] = useState(false);
  const [scanningFile, setScanningFile] = useState(false);

  const stopScanner = useCallback(async () => {
    const inst = scannerRef.current;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // Ignore stop errors during teardown
    }
    try {
      inst.clear();
    } catch {
      // Ignore clear errors during teardown
    }
    scannerRef.current = null;
  }, []);

  const handleDecoded = useCallback(
    (decodedText: string, formatLabel: string) => {
      if (handlingRef.current) return;
      handlingRef.current = true;
      const result = classifyScan(
        decodedText,
        formatLabel,
        products,
        expectedOrderRef,
        expectedOrderNumber,
        expectedQrisPayload,
      );
      setOutcome(result);
      void stopScanner();
    },
    [products, expectedOrderRef, expectedOrderNumber, expectedQrisPayload, stopScanner],
  );

  const startCamera = useCallback(
    async (preferredCameraId?: string) => {
      setCameraState('starting');
      setErrorMsg('');
      handlingRef.current = false;

      await stopScanner();

      const container = document.getElementById(readerId);
      if (!container) return;

      const scanner = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      scannerRef.current = scanner;

      try {
        const list = await Html5Qrcode.getCameras();
        if (list.length > 0) {
          setCameras(list);
        }

        let target: string | MediaTrackConstraints = { facingMode: 'environment' };
        if (preferredCameraId) {
          target = preferredCameraId;
        } else if (list.length > 0) {
          const backIdx = list.findIndex((c) => /back|rear|belakang|environment/i.test(c.label));
          const chosenIdx = backIdx >= 0 ? backIdx : 0;
          setActiveCameraIdx(chosenIdx);
          target = list[chosenIdx].id;
        }

        await scanner.start(
          target,
          {
            fps: 12,
            qrbox: { width: 220, height: 220 },
            aspectRatio: 1,
          },
          (decodedText, decodedResult) => {
            const label = decodedResult?.result?.format?.formatName || 'CODE';
            handleDecoded(decodedText, label);
          },
          () => {
            // Per-frame miss is expected
          },
        );
        setCameraState('active');
      } catch (err) {
        await stopScanner();
        const message = err instanceof Error ? err.message : '';
        if (/notallowed|permission|denied/i.test(message)) {
          setErrorMsg(
            'Izin kamera ditolak. Aktifkan izin kamera di browser atau pilih foto barcode dari galeri.',
          );
        } else if (/notfound|no camera|device/i.test(message)) {
          setErrorMsg('Kamera tidak ditemukan pada perangkat ini. Gunakan opsi pilih gambar dari galeri.');
        } else {
          setErrorMsg('Tidak dapat membuka kamera. Anda tetap bisa mengunggah foto QRIS atau barcode.');
        }
        setCameraState('error');
      }
    },
    [readerId, stopScanner, handleDecoded],
  );

  useEffect(() => {
    if (!open) {
      setOutcome(null);
      setCopied(false);
      setErrorMsg('');
      void stopScanner();
      return;
    }

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 80);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      void stopScanner();
    };
  }, [open, startCamera, stopScanner, onClose]);

  if (!open) return null;

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return;
    const nextIdx = (activeCameraIdx + 1) % cameras.length;
    setActiveCameraIdx(nextIdx);
    await startCamera(cameras[nextIdx].id);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanningFile(true);
    setErrorMsg('');
    try {
      await stopScanner();
      const tempScanner = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      scannerRef.current = tempScanner;
      const result = await tempScanner.scanFileV2(file, false);
      const label = result?.result?.format?.formatName || 'IMAGE';
      handleDecoded(result.decodedText, label);
    } catch {
      setErrorMsg('Barcode atau QRIS tidak terbaca dari gambar tersebut. Pastikan foto tajam dan terang.');
      setCameraState('error');
    } finally {
      setScanningFile(false);
    }
  };

  const handleRescan = () => {
    setOutcome(null);
    setCopied(false);
    setErrorMsg('');
    void startCamera(cameras[activeCameraIdx]?.id);
  };

  const handleCopy = async () => {
    if (!outcome) return;
    try {
      await navigator.clipboard.writeText(outcome.raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleAccept = () => {
    if (!outcome) return;
    onScanAccepted?.(outcome);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Barcode atau QRIS"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FAF9F6] border border-[#D6E0DD] rounded-2xl overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 h-14 bg-white border-b border-[#D6E0DD] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ScanBarcode className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#132220]">
              Scan Barcode / QRIS
            </h3>
          </div>
          <div className="flex items-center gap-1">
            {cameras.length > 1 && !outcome && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                aria-label="Ganti kamera"
                className="p-2 text-[#526663] hover:text-[#132220] rounded-lg cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup scanner"
              className="p-2 text-[#526663] hover:text-[#132220] rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scanner / Viewfinder */}
        <div className="p-5 space-y-4">
          <div className={outcome ? 'hidden' : 'block space-y-4'}>
            <div className="relative mx-auto w-full aspect-square max-w-[320px] rounded-xl overflow-hidden bg-[#132220]">
              <div
                id={readerId}
                className="w-full h-full [&_video]:!w-full [&_video]:!h-full [&_video]:!object-cover [&_#qr-shaded-region]:!hidden [&_img]:!hidden"
              />

              {/* Crisp corner brackets & scan sweep */}
              {cameraState === 'active' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative w-[216px] h-[216px]">
                    <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#0D9488] rounded-tl-lg" />
                    <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#0D9488] rounded-tr-lg" />
                    <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#0D9488] rounded-bl-lg" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#0D9488] rounded-br-lg" />
                    <div className="absolute left-2 right-2 top-1 h-0.5 bg-[#2DD4BF] shadow-[0_0_12px_#2DD4BF] animate-[scanLine_2.1s_ease-in-out_infinite]" />
                  </div>
                </div>
              )}

              {cameraState === 'starting' && !scanningFile && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90 text-sm px-6 text-center bg-[#132220]">
                  <Camera className="w-7 h-7 text-[#2DD4BF] animate-pulse" aria-hidden="true" />
                  <span>Menyiapkan kamera...</span>
                </div>
              )}

              {scanningFile && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90 text-sm px-6 text-center bg-[#132220]/90">
                  <ScanBarcode className="w-7 h-7 text-[#2DD4BF] animate-pulse" aria-hidden="true" />
                  <span>Membaca kode dari gambar...</span>
                </div>
              )}

              {cameraState === 'error' && !scanningFile && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white px-6 text-center bg-[#132220]">
                  <Camera className="w-8 h-8 text-white/60" aria-hidden="true" />
                  <p className="text-xs leading-relaxed text-white/85">
                    {errorMsg || 'Kamera tidak tersedia.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera(cameras[activeCameraIdx]?.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#132220] bg-white rounded-lg hover:bg-white/90 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              )}
            </div>

            <p className="text-xs text-center text-[#526663]">
              Arahkan kamera ke kode QRIS atau barcode kemasan produk.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={scanningFile}
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-[#132220] bg-white border border-[#D6E0DD] rounded-xl hover:bg-[#E9EFED] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <ImageUp className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
              <span>Pilih Gambar dari Galeri</span>
            </button>
          </div>

          {/* Decoded result state */}
          {outcome && (
            <div className="space-y-4">
              <div className="bg-white border border-[#D6E0DD] rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0D9488]/12 flex items-center justify-center shrink-0">
                    <Check className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold text-[#132220]">
                      {outcome.kind === 'order_match'
                        ? 'Cocok dengan Pesanan Aktif'
                        : outcome.kind === 'qris'
                          ? 'Kode QRIS Terbaca'
                          : outcome.kind === 'product'
                            ? 'Produk Ditemukan'
                            : 'Barcode Berhasil Dibaca'}
                    </p>
                    <p className="text-[11px] font-mono text-[#526663] uppercase">
                      Format: {outcome.formatLabel}
                    </p>
                  </div>
                </div>

                {outcome.parsedQris && (
                  <div className="pt-3 border-t border-[#D6E0DD] space-y-1.5 text-xs">
                    <div className="flex justify-between gap-3">
                      <span className="text-[#526663]">Merchant</span>
                      <span className="font-semibold text-[#132220] text-right">
                        {outcome.parsedQris.merchantName}
                      </span>
                    </div>
                    {outcome.parsedQris.merchantCity && (
                      <div className="flex justify-between gap-3">
                        <span className="text-[#526663]">Kota</span>
                        <span className="text-[#132220]">{outcome.parsedQris.merchantCity}</span>
                      </div>
                    )}
                    {outcome.parsedQris.amount !== null && (
                      <div className="flex justify-between gap-3">
                        <span className="text-[#526663]">Nominal</span>
                        <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                          {formatRupiah(outcome.parsedQris.amount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <span className="text-[#526663]">Validasi CRC</span>
                      <span className={outcome.parsedQris.crcValid ? 'text-[#0D9488] font-medium' : 'text-[#B45309] font-medium'}>
                        {outcome.parsedQris.crcValid ? 'Valid' : 'Perlu dicek'}
                      </span>
                    </div>
                  </div>
                )}

                {outcome.kind === 'product' && outcome.matchedProduct && (
                  <div className="pt-3 border-t border-[#D6E0DD] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#132220] truncate">
                        {outcome.matchedProduct.name}
                      </p>
                      <p className="text-xs text-[#526663] tabular-nums">
                        {outcome.matchedProduct.weight} · {formatRupiah(outcome.matchedProduct.price)} · Stok {outcome.matchedProduct.stock}
                      </p>
                    </div>
                  </div>
                )}

                {!outcome.parsedQris && !outcome.matchedProduct && (
                  <div className="pt-3 border-t border-[#D6E0DD]">
                    <p className="font-mono text-xs text-[#132220] break-all bg-[#F4F7F6] rounded-lg px-3 py-2">
                      {outcome.raw}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {outcome.kind === 'order_match' && onConfirmMatchedOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      onScanAccepted?.(outcome);
                      onClose();
                      onConfirmMatchedOrder();
                    }}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-xl hover:bg-[#0F766E] transition-colors cursor-pointer"
                  >
                    Konfirmasi Pembayaran Sekarang
                  </button>
                )}

                {outcome.kind === 'product' && outcome.matchedProduct && allowAddProduct && onAddProduct && outcome.matchedProduct.stock > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddProduct(outcome.matchedProduct!);
                      onScanAccepted?.(outcome);
                      onClose();
                    }}
                    className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-white bg-[#0D9488] rounded-xl hover:bg-[#0F766E] transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Tambah ke Keranjang</span>
                  </button>
                )}

                {(outcome.kind === 'qris' || (outcome.kind === 'order_match' && !onConfirmMatchedOrder)) && (
                  <button
                    type="button"
                    onClick={handleAccept}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-xl hover:bg-[#0F766E] transition-colors cursor-pointer"
                  >
                    Gunakan Hasil Scan
                  </button>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex-1 py-2.5 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#132220] bg-white border border-[#D6E0DD] rounded-xl hover:bg-[#E9EFED] transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRescan}
                    className="flex-1 py-2.5 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#132220] bg-white border border-[#D6E0DD] rounded-xl hover:bg-[#E9EFED] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan Ulang</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
