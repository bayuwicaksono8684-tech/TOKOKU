import { OrderStatus, StockMovementType } from '../types/tokoku';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(value: { toDate?: () => Date } | Date | null | undefined): string {
  if (!value) return 'Baru saja';
  const date = typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function'
    ? value.toDate()
    : value instanceof Date
      ? value
      : null;
  if (!date) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  return `TK-${y}${m}${d}-${suffix}`;
}

export function generatePaymentRef(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'K');
  return `QRIS-${ts.slice(-5)}-${rnd}`;
}

export function getStockState(stock: number, minStock: number): {
  label: string;
  tone: 'ok' | 'low' | 'out';
} {
  if (stock <= 0) return { label: 'Habis', tone: 'out' };
  if (stock <= minStock) return { label: 'Stok menipis', tone: 'low' };
  return { label: 'Tersedia', tone: 'ok' };
}

export function getOrderStatusLabel(status: OrderStatus): {
  label: string;
  tone: 'neutral' | 'warning' | 'success' | 'danger';
} {
  switch (status) {
    case 'pending_qris':
      return { label: 'Menunggu bayar', tone: 'warning' };
    case 'awaiting_confirmation':
      return { label: 'Menunggu verifikasi', tone: 'warning' };
    case 'paid':
      return { label: 'Lunas', tone: 'success' };
    case 'completed':
      return { label: 'Selesai', tone: 'neutral' };
    case 'cancelled':
      return { label: 'Dibatalkan', tone: 'danger' };
  }
}

export function getMovementTypeLabel(type: StockMovementType): string {
  switch (type) {
    case 'restock':
      return 'Restok masuk';
    case 'sale':
      return 'Penjualan QRIS';
    case 'adjustment':
      return 'Penyesuaian';
    case 'initial':
      return 'Stok awal';
  }
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
}
