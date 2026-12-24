import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowDownUp,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatDateTime,
  formatRupiah,
  getMovementTypeLabel,
  getStockState,
} from '../lib/format';
import {
  adjustProductStock,
  createProduct,
  removeProduct,
  saveStoreSettings,
  updateProductDetails,
} from '../lib/firestoreService';
import { buildDynamicQrisPayload, renderQrisDataUrl } from '../lib/qris';
import { IMAGE_PRESET_OPTIONS } from '../lib/seedData';
import {
  Product,
  ProductInput,
  SNACK_CATEGORIES,
  SnackCategory,
  StockMovement,
  StockMovementType,
  StoreSettings,
} from '../types/tokoku';
import { ProductVisual } from './ProductVisual';

interface InventoryViewProps {
  products: Product[];
  movements: StockMovement[];
  settings: StoreSettings;
  user: User | null;
  isAdmin: boolean;
  isPreviewCatalog: boolean;
  seeding: boolean;
  onSeedCatalog: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

type InvSubTab = 'stok' | 'mutasi' | 'qris';
type StockFilter = 'all' | 'low' | 'out' | 'inactive';

const EMPTY_FORM: ProductInput = {
  sku: '',
  name: '',
  category: 'Mie Instan',
  description: '',
  weight: '85 g',
  price: 4000,
  stock: 15,
  minStock: 5,
  imageKey: 'pack_indomie_goreng',
  imageUrl: IMAGE_PRESET_OPTIONS.find((o) => o.key === 'pack_indomie_goreng')?.url || '',
  isActive: true,
  isFeatured: false,
};

export function InventoryView({
  products,
  movements,
  settings,
  user,
  isAdmin,
  isPreviewCatalog,
  seeding,
  onSeedCatalog,
  onSignIn,
  onSignOut,
  onRefresh,
}: InventoryViewProps) {
  const [subTab, setSubTab] = useState<InvSubTab>('stok');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SnackCategory>('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductInput>(EMPTY_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  // Stock adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustMode, setAdjustMode] = useState<StockMovementType>('restock');
  const [adjustQty, setAdjustQty] = useState(10);
  const [adjustNote, setAdjustNote] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // QRIS Settings form
  const [qrisForm, setQrisForm] = useState({
    storeName: settings.storeName,
    merchantCity: settings.merchantCity,
    nmid: settings.nmid,
    merchantPan: settings.merchantPan,
    merchantCategoryCode: settings.merchantCategoryCode,
    defaultMinStock: settings.defaultMinStock,
  });
  const [savingQris, setSavingQris] = useState(false);
  const [previewQrUrl, setPreviewQrUrl] = useState('');

  useEffect(() => {
    setQrisForm({
      storeName: settings.storeName,
      merchantCity: settings.merchantCity,
      nmid: settings.nmid,
      merchantPan: settings.merchantPan,
      merchantCategoryCode: settings.merchantCategoryCode,
      defaultMinStock: settings.defaultMinStock,
    });
  }, [settings]);

  useEffect(() => {
    if (subTab !== 'qris') return;
    const payload = buildDynamicQrisPayload({
      settings: qrisForm,
      amount: 25000,
      orderNumber: 'TK-CONTOH',
      paymentRef: 'QRIS-PREVIEW',
    });
    renderQrisDataUrl(payload).then(setPreviewQrUrl).catch(() => {});
  }, [subTab, qrisForm]);

  const metrics = useMemo(() => {
    const totalSku = products.length;
    const totalUnits = products.reduce((s, p) => s + p.stock, 0);
    const inventoryValue = products.reduce((s, p) => s + p.stock * p.price, 0);
    const attentionCount = products.filter((p) => p.stock <= p.minStock).length;
    return { totalSku, totalUnits, inventoryValue, attentionCount };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (stockFilter === 'out' && p.stock > 0) return false;
      if (stockFilter === 'inactive' && p.isActive) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, search, categoryFilter, stockFilter]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setForm({ ...EMPTY_FORM, minStock: settings.defaultMinStock });
    setFeedback(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      name: product.name,
      category: product.category,
      description: product.description,
      weight: product.weight,
      price: product.price,
      stock: product.stock,
      minStock: product.minStock,
      imageKey: product.imageKey,
      imageUrl: product.imageUrl,
      isActive: product.isActive,
      isFeatured: product.isFeatured,
    });
    setFeedback(null);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProduct(true);
    setFeedback(null);
    try {
      if (editingProduct) {
        await updateProductDetails(editingProduct, form, user.uid);
        setFeedback({ type: 'ok', text: `Produk "${form.name}" berhasil diperbarui.` });
      } else {
        await createProduct(form, user.uid);
        setFeedback({ type: 'ok', text: `Produk "${form.name}" ditambahkan ke inventory.` });
      }
      setProductModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan produk.',
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    setFeedback(null);
    try {
      await removeProduct(deleteTarget.id);
      setFeedback({ type: 'ok', text: `Produk "${deleteTarget.name}" telah dihapus.` });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus produk.',
      });
    } finally {
      setDeletingProduct(false);
    }
  };

  const openAdjustModal = (product: Product) => {
    setAdjustTarget(product);
    setAdjustMode('restock');
    setAdjustQty(10);
    setAdjustNote('');
    setFeedback(null);
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !adjustTarget) return;
    const rawDelta = Math.abs(Math.round(Number(adjustQty)));
    const signedDelta = adjustMode === 'restock' ? rawDelta : -rawDelta;

    setSavingAdjust(true);
    setFeedback(null);
    try {
      const next = await adjustProductStock(
        adjustTarget,
        signedDelta,
        adjustMode,
        adjustNote || (adjustMode === 'restock' ? 'Restok manual' : 'Pengurangan manual'),
        user.uid,
      );
      setFeedback({
        type: 'ok',
        text: `Stok "${adjustTarget.name}" diperbarui menjadi ${next} unit.`,
      });
      setAdjustTarget(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyesuaikan stok.',
      });
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleSaveQris = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingQris(true);
    setFeedback(null);
    try {
      await saveStoreSettings(qrisForm, user.uid);
      setFeedback({ type: 'ok', text: 'Pengaturan merchant QRIS berhasil disimpan.' });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan QRIS.',
      });
    } finally {
      setSavingQris(false);
    }
  };

  if (!user || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1C1B19] tracking-tight">
          Manajemen Inventory Tokoku
        </h1>
        <p className="mt-2 text-sm text-[#63605A] max-w-md mx-auto">
          {!user
            ? 'Masuk menggunakan akun admin toko (Google) untuk menambah snack, mengatur restok, memantau mutasi, dan mengelola pengaturan QRIS.'
            : `Akun ${user.email} tidak memiliki akses admin inventory. Masuk dengan akun pemilik toko untuk mengelola stok.`}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {!user ? (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Masuk dengan Google</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F3F2EE] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Ganti akun</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1B19] tracking-tight">
            Manajemen Inventory
          </h1>
          <p className="mt-1 text-sm text-[#63605A]">
            Masuk sebagai {user.email} · Kontrol penuh katalog snack, stok masuk/keluar, dan konfigurasi QRIS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Produk</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#63605A] bg-white border border-[#E6E4DD] rounded-lg hover:text-[#1C1B19] hover:bg-[#F3F2EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#E6E4DD] py-5 gap-y-4">
        <div className="pr-4">
          <p className="text-xs text-[#63605A]">Total SKU</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B19] tabular-nums">
            {metrics.totalSku}
          </p>
        </div>
        <div className="lg:border-l lg:border-[#E6E4DD] lg:pl-6 pr-4">
          <p className="text-xs text-[#63605A]">Total stok fisik</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1C1B19] tabular-nums">
            {metrics.totalUnits} unit
          </p>
        </div>
        <div className="lg:border-l lg:border-[#E6E4DD] lg:pl-6 pr-4">
          <p className="text-xs text-[#63605A]">Nilai stok retail</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0D9488] tabular-nums">
            {formatRupiah(metrics.inventoryValue)}
          </p>
        </div>
        <div className="lg:border-l lg:border-[#E6E4DD] lg:pl-6">
          <p className="text-xs text-[#63605A]">Perlu restok / habis</p>
          <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${metrics.attentionCount > 0 ? 'text-[#B45309]' : 'text-[#1C1B19]'}`}>
            {metrics.attentionCount} SKU
          </p>
        </div>
      </div>

      {isPreviewCatalog && (
        <div className="mt-6 px-5 py-4 bg-[#F3F2EE] border border-[#E6E4DD] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#1C1B19]">
              Database produk masih kosong
            </p>
            <p className="mt-0.5 text-xs text-[#63605A]">
              Muat 36 menu Kantin Kejujuran Informa Living Plaza Cinere beserta pengaturan QRIS default ke Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedCatalog}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Menyimpan...' : 'Muat Menu Kantin (36 SKU)'}
          </button>
        </div>
      )}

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

      {/* Workspace Sub-tabs */}
      <div className="mt-6 flex items-center gap-1 p-1 bg-[#F3F2EE] rounded-lg w-fit">
        {(
          [
            ['stok', 'Stok Produk'],
            ['mutasi', 'Riwayat Mutasi'],
            ['qris', 'Pengaturan QRIS'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-4 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              subTab === id
                ? 'bg-white text-[#1C1B19] shadow-sm'
                : 'text-[#63605A] hover:text-[#1C1B19]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sub-tab: Stok Produk */}
      {subTab === 'stok' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#63605A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari SKU atau nama produk..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg text-[#1C1B19] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | SnackCategory)}
              aria-label="Filter kategori"
              className="px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg text-[#1C1B19] cursor-pointer"
            >
              <option value="all">Semua kategori</option>
              {SNACK_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              aria-label="Filter status stok"
              className="px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg text-[#1C1B19] cursor-pointer"
            >
              <option value="all">Semua status stok</option>
              <option value="low">Stok menipis</option>
              <option value="out">Stok habis</option>
              <option value="inactive">Disembunyikan</option>
            </select>
          </div>

          <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E6E4DD] bg-[#F3F2EE]/60 text-left text-xs font-medium text-[#63605A]">
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD]">
                {filteredProducts.map((p) => {
                  const st = getStockState(p.stock, p.minStock);
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF9F6] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-[#63605A] whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-md overflow-hidden border border-[#E6E4DD] bg-[#F3F2EE] shrink-0">
                            <ProductVisual
                              name={p.name}
                              sku={p.sku}
                              weight={p.weight}
                              category={p.category}
                              imageUrl={p.imageUrl}
                              imageKey={p.imageKey}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#1C1B19] truncate max-w-[220px]">
                              {p.name}
                            </p>
                            <p className="text-xs text-[#63605A]">{p.weight}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#63605A] whitespace-nowrap">
                        {p.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1C1B19] whitespace-nowrap">
                        {formatRupiah(p.price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-[#1C1B19]">{p.stock}</span>
                        <span className="text-xs text-[#63605A]"> / min {p.minStock}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {!p.isActive ? (
                          <span className="text-[#63605A]">Disembunyikan</span>
                        ) : st.tone === 'out' ? (
                          <span className="font-semibold text-[#B91C1C]">Habis</span>
                        ) : st.tone === 'low' ? (
                          <span className="font-semibold text-[#B45309]">Menipis</span>
                        ) : (
                          <span className="font-medium text-[#0D9488]">Tersedia</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isPreviewCatalog}
                            onClick={() => openAdjustModal(p)}
                            title="Sesuaikan stok"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1C1B19] bg-[#F3F2EE] hover:bg-[#E6E4DD] disabled:opacity-40 rounded-md cursor-pointer"
                          >
                            <ArrowDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Stok</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPreviewCatalog}
                            onClick={() => openEditProduct(p)}
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 text-[#63605A] hover:text-[#1C1B19] disabled:opacity-40 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isPreviewCatalog}
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Hapus ${p.name}`}
                            className="p-1.5 text-[#63605A] hover:text-[#B91C1C] disabled:opacity-40 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-[#63605A]">
                      Tidak ada produk yang cocok dengan filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab: Riwayat Mutasi */}
      {subTab === 'mutasi' && (
        <div className="mt-6 bg-white border border-[#E6E4DD] rounded-xl overflow-x-auto">
          {movements.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#63605A]">
              Belum ada catatan mutasi stok. Penyesuaian restok atau penjualan QRIS akan tercatat otomatis di sini.
            </div>
          ) : (
            <table className="w-full text-sm border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E6E4DD] bg-[#F3F2EE]/60 text-left text-xs font-medium text-[#63605A]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Perubahan</th>
                  <th className="py-3 px-4 text-right">Stok Akhir</th>
                  <th className="py-3 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD]">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 text-xs text-[#63605A] whitespace-nowrap tabular-nums">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#63605A] whitespace-nowrap">
                      {m.sku}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#1C1B19]">
                      {m.productName}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#63605A] whitespace-nowrap">
                      {getMovementTypeLabel(m.type)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        m.quantityDelta > 0 ? 'text-[#0D9488]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#1C1B19] tabular-nums whitespace-nowrap">
                      {m.newStock}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#63605A]">
                      {m.note || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-tab: Pengaturan QRIS */}
      {subTab === 'qris' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveQris}
            className="lg:col-span-7 bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
                Identitas Merchant QRIS
              </h2>
              <p className="mt-1 text-xs text-[#63605A]">
                Data ini digunakan untuk menyusun payload EMVCo QRIS dinamis saat pelanggan checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Nama Merchant</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={qrisForm.storeName}
                  onChange={(e) => setQrisForm({ ...qrisForm, storeName: e.target.value.toUpperCase() })}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Kota Merchant</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={qrisForm.merchantCity}
                  onChange={(e) => setQrisForm({ ...qrisForm, merchantCity: e.target.value.toUpperCase() })}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">NMID</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={qrisForm.nmid}
                  onChange={(e) => setQrisForm({ ...qrisForm, nmid: e.target.value.toUpperCase() })}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Merchant PAN (Angka)</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={qrisForm.merchantPan}
                  onChange={(e) => setQrisForm({ ...qrisForm, merchantPan: e.target.value.replace(/\D/g, '') })}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">MCC (4 digit)</label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={qrisForm.merchantCategoryCode}
                  onChange={(e) => setQrisForm({ ...qrisForm, merchantCategoryCode: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Default Batas Stok Minimum</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={qrisForm.defaultMinStock}
                  onChange={(e) => setQrisForm({ ...qrisForm, defaultMinStock: Number(e.target.value) })}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingQris}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
            >
              {savingQris ? 'Menyimpan...' : 'Simpan Pengaturan QRIS'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-[#E6E4DD] rounded-xl p-6 text-center">
            <p className="text-xs font-medium text-[#63605A]">Pratinjau QRIS (Rp25.000)</p>
            <p className="mt-2 font-display text-lg font-semibold text-[#1C1B19]">
              {qrisForm.storeName || 'TOKOKU SNACK'}
            </p>
            <p className="font-mono text-xs text-[#63605A]">
              {qrisForm.merchantCity} · NMID: {qrisForm.nmid}
            </p>
            <div className="mt-4 mx-auto w-48 h-48 border border-[#E6E4DD] rounded-lg p-2 flex items-center justify-center">
              {previewQrUrl && (
                <img src={previewQrUrl} alt="Pratinjau kode QRIS" className="w-full h-full object-contain" />
              )}
            </div>
            <p className="mt-3 text-xs text-[#63605A]">
              Checksum CRC16-CCITT dihitung otomatis untuk setiap nominal pesanan.
            </p>
          </div>
        </div>
      )}

      {/* Modal: Tambah / Edit Produk */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setProductModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#FAF9F6] border border-[#E6E4DD] rounded-xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 h-14 bg-white border-b border-[#E6E4DD] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Snack'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Tutup"
                className="p-1 text-[#63605A] hover:text-[#1C1B19] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Kode SKU</label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    placeholder="TK-KRP-010"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as SnackCategory })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg cursor-pointer"
                  >
                    {SNACK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Nama Produk</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Keripik Ubi Ungu Madu"
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Berat</label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Harga (Rp)</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    max={5000000}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Stok</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1B19]">Min Stok</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={10000}
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                    className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E6E4DD] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                <div className="sm:col-span-9 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1B19]">Pilih Foto Produk</label>
                    <select
                      value={form.imageKey}
                      onChange={(e) => {
                        const chosen = IMAGE_PRESET_OPTIONS.find((opt) => opt.key === e.target.value);
                        if (chosen) {
                          setForm({ ...form, imageKey: chosen.key, imageUrl: chosen.url });
                        }
                      }}
                      className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg cursor-pointer"
                    >
                      {IMAGE_PRESET_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1B19]">
                      Atau URL Gambar Kustom (opsional)
                    </label>
                    <input
                      type="url"
                      maxLength={300}
                      placeholder="https://..."
                      value={form.imageUrl}
                      onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                      className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-[#E6E4DD] rounded-lg"
                    />
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <span className="block text-xs font-medium text-[#1C1B19] mb-1">Pratinjau</span>
                  <div className="w-24 h-24 sm:w-full sm:aspect-square rounded-lg border border-[#E6E4DD] bg-white overflow-hidden">
                    <ProductVisual
                      name={form.name || 'Produk'}
                      sku={form.sku || 'SKU'}
                      weight={form.weight || ''}
                      category={form.category}
                      imageUrl={form.imageUrl}
                      imageKey={form.imageKey}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Deskripsi</label>
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  maxLength={400}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Rasa, tekstur, dan detail kemasan..."
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="accent-[#0D9488] w-4 h-4"
                  />
                  <span>Tampilkan di etalase</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="accent-[#0D9488] w-4 h-4"
                  />
                  <span>Tandai unggulan</span>
                </label>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#E6E4DD]">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg hover:bg-[#F3F2EE] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Penyesuaian Stok */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#FAF9F6] border border-[#E6E4DD] rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 h-14 bg-white border-b border-[#E6E4DD] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
                Sesuaikan Stok
              </h2>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                aria-label="Tutup"
                className="p-1 text-[#63605A] hover:text-[#1C1B19] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjust} className="p-6 space-y-4">
              <div>
                <p className="text-sm font-semibold text-[#1C1B19]">{adjustTarget.name}</p>
                <p className="text-xs text-[#63605A] font-mono tabular-nums">
                  {adjustTarget.sku} · Stok saat ini: {adjustTarget.stock} unit
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustMode('restock')}
                  className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    adjustMode === 'restock'
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'bg-white text-[#1C1B19] border-[#E6E4DD]'
                  }`}
                >
                  Restok Masuk (+)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustMode('adjustment')}
                  className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    adjustMode === 'adjustment'
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : 'bg-white text-[#1C1B19] border-[#E6E4DD]'
                  }`}
                >
                  Pengurangan (−)
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Jumlah unit</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={10000}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#E6E4DD] rounded-lg"
                />
                <p className="mt-1 text-xs text-[#63605A] tabular-nums">
                  Estimasi stok akhir:{' '}
                  <strong className="text-[#1C1B19]">
                    {adjustTarget.stock + (adjustMode === 'restock' ? Math.abs(adjustQty) : -Math.abs(adjustQty))} unit
                  </strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B19]">Catatan (opsional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Contoh: Kiriman supplier batch #12"
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#E6E4DD] rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAdjust}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
                >
                  {savingAdjust ? 'Menyimpan...' : 'Simpan Mutasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Produk */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-[#FAF9F6] border border-[#E6E4DD] rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-semibold text-[#1C1B19]">
              Hapus produk ini?
            </h2>
            <p className="mt-2 text-sm text-[#63605A]">
              <strong className="text-[#1C1B19]">{deleteTarget.name}</strong> ({deleteTarget.sku}) akan dihapus dari katalog dan inventory.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#1C1B19] bg-white border border-[#E6E4DD] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={handleConfirmDeleteProduct}
                className="px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
              >
                {deletingProduct ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
