import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, Download, LogIn, QrCode, ScanBarcode, X } from 'lucide-react';
import {
  formatRupiah,
  generateOrderNumber,
  generatePaymentRef,
} from '../lib/format';
import {
  confirmOrderPaidAndDeductStock,
  createQrisOrder,
  markOrderAwaitingConfirmation,
} from '../lib/firestoreService';
import { buildDynamicQrisPayload, renderQrisDataUrl } from '../lib/qris';
import { CartItem, Order, Product, StoreSettings } from '../types/tokoku';
import { BarcodeScannerModal, ScanOutcome } from './BarcodeScannerModal';

interface QrisCheckoutModalProps {
  open: boolean;
  items: CartItem[];
  products: Product[];
  existingOrder?: Order | null;
  settings: StoreSettings;
  user: User | null;
  isAdmin: boolean;
  isPreviewCatalog: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onAddProductToCart: (product: Product) => void;
  onOrderCreated: (orderId: string) => void;
  onOrderUpdated: () => Promise<void>;
  onClearCart: () => void;
  onOpenOrders: () => void;
}

type CheckoutStep = 'form' | 'qris' | 'done';

export function QrisCheckoutModal({
  open,
  items,
  products,
  existingOrder,
  settings,
  user,
  isAdmin,
  isPreviewCatalog,
  onClose,
  onSignIn,
  onAddProductToCart,
  onOrderCreated,
  onOrderUpdated,
  onClearCart,
  onOpenOrders,
}: QrisCheckoutModalProps) {
  const [step, setStep] = useState<CheckoutStep>('form');
  const [customerName, setCustomerName] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScan, setLastScan] = useState<ScanOutcome | null>(null);

  const [orderNumber, setOrderNumber] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [orderId, setOrderId] = useState('');
  const [qrisPayload, setQrisPayload] = useState('');
  const [qrisDataUrl, setQrisDataUrl] = useState('');
  const [totalAmount, setTotalAmount] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [receiptStatus, setReceiptStatus] = useState<'awaiting_confirmation' | 'paid'>('paid');
  const [activeItems, setActiveItems] = useState<Array<{ productId: string; name: string; price: number; qty: number }>>([]);

  useEffect(() => {
    if (!open) {
      setScannerOpen(false);
      return;
    }
    setError('');
    setCopied(false);
    setLastScan(null);

    if (existingOrder) {
      setOrderId(existingOrder.id);
      setOrderNumber(existingOrder.orderNumber);
      setPaymentRef(existingOrder.paymentRef);
      setCustomerName(existingOrder.customerName);
      setCustomerNote(existingOrder.customerNote);
      setTotalAmount(existingOrder.totalAmount);
      setTotalItems(existingOrder.totalItems);
      setQrisPayload(existingOrder.qrisPayload);
      setActiveItems(existingOrder.items);
      setStep(existingOrder.status === 'paid' || existingOrder.status === 'completed' ? 'done' : 'qris');
      if (existingOrder.status === 'paid' || existingOrder.status === 'completed') {
        setReceiptStatus('paid');
      } else if (existingOrder.status === 'awaiting_confirmation') {
        setReceiptStatus('awaiting_confirmation');
      }
      renderQrisDataUrl(existingOrder.qrisPayload)
        .then(setQrisDataUrl)
        .catch(() => setError('Gagal merender gambar kode QRIS.'));
      return;
    }

    setStep('form');
    setOrderId('');
    setQrisPayload('');
    setQrisDataUrl('');
    setCustomerName(user?.displayName || '');
    setCustomerNote('');
  }, [open, existingOrder, user?.displayName]);

  // Keep checkout line items & totals synced when user adds snacks via barcode scan on the form step
  useEffect(() => {
    if (!open || existingOrder || step !== 'form') return;
    setTotalAmount(items.reduce((sum, item) => sum + item.price * item.qty, 0));
    setTotalItems(items.reduce((sum, item) => sum + item.qty, 0));
    setActiveItems(
      items.map((i) => ({ productId: i.productId, name: i.name, price: i.price, qty: i.qty })),
    );
  }, [open, existingOrder, step, items]);

  if (!open) return null;

  const handleGenerateQris = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      setError('Silakan masuk dengan akun Google terlebih dahulu untuk membuat pesanan.');
      return;
    }

    if (isPreviewCatalog) {
      setError('Katalog masih dalam mode pratinjau. Simpan katalog awal di halaman Inventory terlebih dahulu.');
      return;
    }

    if (customerName.trim().length < 2) {
      setError('Nama pemesan wajib diisi minimal 2 karakter.');
      return;
    }

    if (items.length === 0) {
      setError('Keranjang masih kosong.');
      return;
    }

    setBusy(true);
    try {
      const nextOrderNumber = generateOrderNumber();
      const nextPaymentRef = generatePaymentRef();
      const payload = buildDynamicQrisPayload({
        settings,
        amount: totalAmount,
        orderNumber: nextOrderNumber,
        paymentRef: nextPaymentRef,
      });

      const qrUrl = await renderQrisDataUrl(payload);
      const newOrderId = await createQrisOrder({
        orderNumber: nextOrderNumber,
        buyerId: user.uid,
        customerName: customerName.trim(),
        customerNote: customerNote.trim(),
        items: activeItems,
        totalItems,
        totalAmount,
        paymentRef: nextPaymentRef,
        qrisPayload: payload,
      });

      setOrderId(newOrderId);
      setOrderNumber(nextOrderNumber);
      setPaymentRef(nextPaymentRef);
      setQrisPayload(payload);
      setQrisDataUrl(qrUrl);
      setStep('qris');
      onClearCart();
      onOrderCreated(newOrderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tagihan QRIS.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(qrisPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Tidak dapat menyalin payload QRIS ke clipboard.');
    }
  };

  const handleDownloadQr = () => {
    if (!qrisDataUrl) return;
    const link = document.createElement('a');
    link.href = qrisDataUrl;
    link.download = `QRIS-${orderNumber || 'TOKOKU'}.png`;
    link.click();
  };

  const handleConfirmPayment = async () => {
    if (!orderId || !user) return;
    setError('');
    setBusy(true);
    try {
      if (isAdmin) {
        await confirmOrderPaidAndDeductStock(
          {
            id: orderId,
            orderNumber,
            buyerId: existingOrder?.buyerId || user.uid,
            customerName,
            customerNote,
            items: activeItems,
            totalItems,
            totalAmount,
            paymentMethod: 'QRIS',
            paymentRef,
            qrisPayload,
            status: existingOrder?.status || 'pending_qris',
            createdAt: existingOrder?.createdAt || null,
            updatedAt: existingOrder?.updatedAt || null,
          },
          user.uid,
        );
        setReceiptStatus('paid');
      } else {
        await markOrderAwaitingConfirmation(orderId);
        setReceiptStatus('awaiting_confirmation');
      }
      await onOrderUpdated();
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengonfirmasi pembayaran.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Pembayaran QRIS"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#FAF9F6] border border-[#E6E4DD] rounded-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 h-16 border-b border-[#E6E4DD] bg-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
              {step === 'form'
                ? 'Checkout QRIS'
                : step === 'qris'
                  ? 'Scan Kode QRIS'
                  : receiptStatus === 'paid'
                    ? 'Pembayaran Lunas'
                    : 'Menunggu Verifikasi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela QRIS"
            className="p-1.5 text-[#63605A] hover:text-[#1C1B19] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="mb-4 px-4 py-3 text-sm text-[#B91C1C] bg-[#B91C1C]/8 border border-[#B91C1C]/20 rounded-lg">
              {error}
            </div>
          )}

          {lastScan && (step === 'form' || step === 'qris') && (
            <div className="mb-4 px-4 py-3 text-xs text-[#0F766E] bg-[#0D9488]/10 border border-[#0D9488]/25 rounded-lg flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {lastScan.kind === 'order_match'
                    ? 'Barcode / QRIS cocok dengan pesanan'
                    : lastScan.kind === 'qris'
                      ? `QRIS terbaca: ${lastScan.parsedQris?.merchantName || 'Merchant QRIS'}`
                      : lastScan.kind === 'product'
                        ? `Produk di-scan: ${lastScan.matchedProduct?.name || ''}`
                        : 'Kode barcode berhasil dibaca'}
                </p>
                {lastScan.kind === 'qris' && lastScan.parsedQris?.merchantCity && (
                  <p className="mt-0.5 text-[#0F766E]/80">
                    {lastScan.parsedQris.merchantCity}
                    {lastScan.parsedQris.amount ? ` · ${formatRupiah(lastScan.parsedQris.amount)}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLastScan(null)}
                aria-label="Hapus info scan"
                className="text-[#0F766E] hover:text-[#132220] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {step === 'form' && (
            <form onSubmit={handleGenerateQris} className="space-y-5">
              <div className="bg-white border border-[#E6E4DD] rounded-lg divide-y divide-[#E6E4DD]">
                {activeItems.map((item) => (
                  <div
                    key={item.productId}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-[#1C1B19] truncate">
                      {item.name} <span className="text-[#63605A] tabular-nums">× {item.qty}</span>
                    </span>
                    <span className="font-mono font-medium text-[#1C1B19] tabular-nums shrink-0">
                      {formatRupiah(item.price * item.qty)}
                    </span>
                  </div>
                ))}
                <div className="px-4 py-3 flex items-center justify-between bg-[#F3F2EE]">
                  <span className="text-sm font-semibold text-[#1C1B19]">Total Tagihan</span>
                  <span className="font-mono text-lg font-semibold text-[#0D9488] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-[#0D9488] bg-[#0D9488]/10 border border-[#0D9488]/30 rounded-lg hover:bg-[#0D9488]/15 transition-colors cursor-pointer"
              >
                <ScanBarcode className="w-4 h-4" aria-hidden="true" />
                <span>Scan Barcode</span>
              </button>

              {!user ? (
                <div className="p-5 bg-white border border-[#E6E4DD] rounded-lg text-center">
                  <p className="text-sm font-semibold text-[#1C1B19]">
                    Masuk untuk menyimpan pesanan QRIS Anda
                  </p>
                  <p className="mt-1 text-xs text-[#63605A]">
                    Riwayat tagihan dan status pembayaran akan tersimpan aman di akun Anda.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Masuk dengan Google</span>
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="customer-name" className="block text-xs font-medium text-[#1C1B19]">
                      Nama pemesan
                    </label>
                    <input
                      id="customer-name"
                      type="text"
                      required
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-[#E6E4DD] rounded-lg text-[#1C1B19] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label htmlFor="customer-note" className="block text-xs font-medium text-[#1C1B19]">
                      Catatan pengambilan / pengiriman (opsional)
                    </label>
                    <textarea
                      id="customer-note"
                      rows={2}
                      maxLength={240}
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="Contoh: Ambil di toko pukul 16.00 atau kirim gosend"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-[#E6E4DD] rounded-lg text-[#1C1B19] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || isPreviewCatalog}
                    className="w-full py-3 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy ? 'Membuat kode QRIS...' : `Buat Kode QRIS · ${formatRupiah(totalAmount)}`}
                  </button>
                </>
              )}
            </form>
          )}

          {step === 'qris' && (
            <div className="space-y-5">
              {/* Clean authentic QRIS Standee Frame */}
              <div className="mx-auto max-w-sm bg-white border border-[#E6E4DD] rounded-xl p-6 text-center">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#63605A] pb-3 border-b border-[#E6E4DD]">
                  <span className="font-semibold text-[#1C1B19] tracking-wide">QRIS</span>
                  <span>{settings.merchantCity}</span>
                </div>

                <p className="mt-3 font-display text-base font-semibold text-[#1C1B19]">
                  {settings.storeName}
                </p>
                <p className="font-mono text-[11px] text-[#63605A] tabular-nums">
                  NMID: {settings.nmid}
                </p>

                <div className="mt-4 mx-auto w-56 h-56 bg-white border border-[#E6E4DD] rounded-lg flex items-center justify-center p-2">
                  {qrisDataUrl ? (
                    <img
                      src={qrisDataUrl}
                      alt={`Kode QRIS untuk pesanan ${orderNumber}`}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-[#63605A]">Menyiapkan QRIS...</span>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#E6E4DD]">
                  <p className="text-xs text-[#63605A]">Nominal pembayaran</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-[#0D9488] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#63605A]">
                    {orderNumber} · {paymentRef}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0D9488] bg-[#0D9488]/10 hover:bg-[#0D9488]/15 border border-[#0D9488]/30 rounded-lg transition-colors cursor-pointer"
                  >
                    <ScanBarcode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan Barcode</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B19] bg-[#F3F2EE] hover:bg-[#E6E4DD] rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unduh QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPayload}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B19] bg-[#F3F2EE] hover:bg-[#E6E4DD] rounded-lg transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copied ? 'Tersalin' : 'Salin Payload'}</span>
                  </button>
                </div>
              </div>

              <div className="text-xs text-[#63605A] leading-relaxed">
                Scan menggunakan aplikasi mobile banking atau e-wallet (BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana, ShopeePay). Nominal otomatis terisi sesuai total pesanan.
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmPayment}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy
                    ? 'Memproses...'
                    : isAdmin
                      ? 'Konfirmasi Lunas & Potong Stok'
                      : 'Saya Sudah Bayar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="py-2.5 px-4 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F3F2EE] transition-colors cursor-pointer"
                >
                  Bayar Nanti
                </button>
              </div>
            </div>
          )}

          {step === 'done' && (
            <div className="py-4 text-center space-y-5">
              <div className="mx-auto w-12 h-12 rounded-full bg-[#0D9488]/10 flex items-center justify-center">
                <Check className="w-6 h-6 text-[#0D9488]" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1C1B19]">
                  {receiptStatus === 'paid'
                    ? 'Pembayaran QRIS Dikonfirmasi'
                    : 'Konfirmasi Pembayaran Terkirim'}
                </h3>
                <p className="mt-1.5 text-sm text-[#63605A] max-w-sm mx-auto">
                  {receiptStatus === 'paid'
                    ? 'Stok inventory telah dikurangi secara otomatis dan tercatat pada riwayat mutasi.'
                    : 'Admin Tokoku akan segera memverifikasi pembayaran Anda dan memperbarui status pesanan.'}
                </p>
              </div>

              <div className="text-left bg-white border border-[#E6E4DD] rounded-lg p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#63605A]">Nomor pesanan</span>
                  <span className="font-mono font-semibold text-[#1C1B19]">{orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63605A]">Pemesan</span>
                  <span className="font-medium text-[#1C1B19]">{customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#63605A]">Metode</span>
                  <span className="font-medium text-[#1C1B19]">QRIS ({paymentRef})</span>
                </div>
                <div className="pt-2 border-t border-[#E6E4DD] flex justify-between">
                  <span className="font-semibold text-[#1C1B19]">Total dibayar</span>
                  <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
                >
                  Lihat Riwayat Pesanan
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-4 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F3F2EE] transition-colors cursor-pointer"
                >
                  Kembali ke Etalase
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        products={products}
        allowAddProduct={step === 'form'}
        expectedOrderRef={step === 'qris' ? paymentRef : undefined}
        expectedOrderNumber={step === 'qris' ? orderNumber : undefined}
        expectedQrisPayload={step === 'qris' ? qrisPayload : undefined}
        onClose={() => setScannerOpen(false)}
        onAddProduct={onAddProductToCart}
        onScanAccepted={(outcome) => setLastScan(outcome)}
        onConfirmMatchedOrder={step === 'qris' ? () => void handleConfirmPayment() : undefined}
      />
    </div>
  );
}
