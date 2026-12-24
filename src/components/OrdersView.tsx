import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { LogIn, QrCode, RefreshCw } from 'lucide-react';
import { formatDateTime, formatRupiah, getOrderStatusLabel } from '../lib/format';
import { cancelOrder, completeOrder, confirmOrderPaidAndDeductStock } from '../lib/firestoreService';
import { Order, OrderStatus } from '../types/tokoku';

interface OrdersViewProps {
  orders: Order[];
  loading: boolean;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenQrisModal: (order: Order) => void;
  onGoStorefront: () => void;
}

export function OrdersView({
  orders,
  loading,
  user,
  isAdmin,
  onSignIn,
  onRefresh,
  onOpenQrisModal,
  onGoStorefront,
}: OrdersViewProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | OrderStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  const filtered = useMemo(() => {
    if (filterStatus === 'all') return orders;
    return orders.filter((o) => o.status === filterStatus);
  }, [orders, filterStatus]);

  const paidRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'paid' || o.status === 'completed')
        .reduce((sum, o) => sum + o.totalAmount, 0),
    [orders],
  );

  const pendingCount = useMemo(
    () =>
      orders.filter((o) => o.status === 'pending_qris' || o.status === 'awaiting_confirmation')
        .length,
    [orders],
  );

  const handleAction = async (
    order: Order,
    action: 'paid' | 'complete' | 'cancel',
  ) => {
    if (!user) return;
    setFeedback(null);
    setBusyId(order.id);
    try {
      if (action === 'paid') {
        await confirmOrderPaidAndDeductStock(order, user.uid);
        setFeedback({ type: 'ok', text: `Pesanan ${order.orderNumber} lunas dan stok telah diperbarui.` });
      } else if (action === 'complete') {
        await completeOrder(order.id);
        setFeedback({ type: 'ok', text: `Pesanan ${order.orderNumber} ditandai selesai.` });
      } else {
        await cancelOrder(order.id);
        setFeedback({ type: 'ok', text: `Pesanan ${order.orderNumber} dibatalkan.` });
      }
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1C1B19] tracking-tight">
          Riwayat Pesanan QRIS
        </h1>
        <p className="mt-2 text-sm text-[#63605A] max-w-md mx-auto">
          Masuk dengan akun Google untuk melihat status pembayaran QRIS, menampilkan ulang kode bayar, atau memverifikasi transaksi toko.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" aria-hidden="true" />
          <span>Masuk dengan Google</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1B19] tracking-tight">
            Pesanan QRIS
          </h1>
          <p className="mt-1 text-sm text-[#63605A]">
            {isAdmin
              ? 'Kelola dan konfirmasi pembayaran QRIS seluruh pelanggan. Konfirmasi lunas otomatis memotong stok.'
              : 'Daftar transaksi QRIS yang Anda buat di Tokoku.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F3F2EE] transition-colors self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Segarkan</span>
        </button>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-[#E6E4DD] py-5 gap-y-4">
        <div>
          <p className="text-xs text-[#63605A]">Total pesanan</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B19] tabular-nums">
            {orders.length}
          </p>
        </div>
        <div className="sm:border-l sm:border-[#E6E4DD] sm:pl-6">
          <p className="text-xs text-[#63605A]">Menunggu pembayaran / verifikasi</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="sm:border-l sm:border-[#E6E4DD] sm:pl-6">
          <p className="text-xs text-[#63605A]">
            {isAdmin ? 'Pendapatan terkonfirmasi' : 'Total belanja lunas'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0D9488] tabular-nums">
            {formatRupiah(paidRevenue)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-6 px-4 py-3 text-sm rounded-lg border ${
            feedback.type === 'ok'
              ? 'text-[#0D9488] bg-[#0D9488]/8 border-[#0D9488]/20'
              : 'text-[#B91C1C] bg-[#B91C1C]/8 border-[#B91C1C]/20'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex items-center gap-2 overflow-x-auto py-5">
        {(
          [
            ['all', 'Semua'],
            ['pending_qris', 'Menunggu bayar'],
            ['awaiting_confirmation', 'Perlu verifikasi'],
            ['paid', 'Lunas'],
            ['completed', 'Selesai'],
            ['cancelled', 'Dibatalkan'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setFilterStatus(val)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filterStatus === val
                ? 'bg-[#1C1B19] text-white'
                : 'bg-[#F3F2EE] text-[#63605A] hover:text-[#1C1B19]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 bg-[#EFECE5] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white border border-[#E6E4DD] rounded-xl">
          <p className="font-display text-lg font-semibold text-[#1C1B19]">
            Belum ada pesanan
          </p>
          <p className="mt-1 text-sm text-[#63605A]">
            Pesanan yang dibuat melalui checkout QRIS akan muncul di sini.
          </p>
          <button
            type="button"
            onClick={onGoStorefront}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
          >
            Belanja snack
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E6E4DD] rounded-xl divide-y divide-[#E6E4DD] overflow-hidden">
          {filtered.map((order) => {
            const st = getOrderStatusLabel(order.status);
            const busy = busyId === order.id;

            return (
              <div
                key={order.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF9F6] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono font-semibold text-[#1C1B19]">
                      {order.orderNumber}
                    </span>
                    <span aria-hidden="true" className="text-[#63605A]">·</span>
                    <span
                      className={
                        st.tone === 'success'
                          ? 'font-semibold text-[#0D9488]'
                          : st.tone === 'warning'
                            ? 'font-semibold text-[#B45309]'
                            : st.tone === 'danger'
                              ? 'font-semibold text-[#B91C1C]'
                              : 'font-medium text-[#63605A]'
                      }
                    >
                      {st.label}
                    </span>
                    <span aria-hidden="true" className="text-[#63605A]">·</span>
                    <span className="text-[#63605A] tabular-nums">
                      {formatDateTime(order.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-semibold text-[#1C1B19]">
                    {order.customerName}{' '}
                    <span className="font-normal text-[#63605A]">
                      — {order.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                    </span>
                  </p>

                  {order.customerNote && (
                    <p className="mt-1 text-xs text-[#63605A]">
                      Catatan: {order.customerNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <span className="font-mono text-base font-semibold text-[#1C1B19] tabular-nums mr-1">
                    {formatRupiah(order.totalAmount)}
                  </span>

                  {(order.status === 'pending_qris' || order.status === 'awaiting_confirmation') && (
                    <button
                      type="button"
                      onClick={() => onOpenQrisModal(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B19] bg-[#F3F2EE] hover:bg-[#E6E4DD] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lihat QRIS</span>
                    </button>
                  )}

                  {isAdmin &&
                    (order.status === 'pending_qris' || order.status === 'awaiting_confirmation') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(order, 'paid')}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Konfirmasi Lunas
                      </button>
                    )}

                  {isAdmin && order.status === 'paid' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(order, 'complete')}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B19] hover:bg-[#33312E] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Tandai Selesai
                    </button>
                  )}

                  {(order.status === 'pending_qris' ||
                    (isAdmin &&
                      (order.status === 'awaiting_confirmation' || order.status === 'paid'))) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(order, 'cancel')}
                      className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] bg-white border border-[#E6E4DD] hover:bg-[#B91C1C]/8 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
