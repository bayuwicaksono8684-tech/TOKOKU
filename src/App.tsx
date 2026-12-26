import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { OrdersView } from './components/OrdersView';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  pickRandomPromoSelection,
  PosterThemeId,
  PromoPopupModal,
} from './components/PromoPopupModal';
import { QrisCheckoutModal } from './components/QrisCheckoutModal';
import { SplashScreen } from './components/SplashScreen';
import { StorefrontView } from './components/StorefrontView';
import { AppBottomNav, AppTab, AppTopHeader } from './components/TopBar';
import {
  ADMIN_EMAIL,
  auth,
  db,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  fetchActiveProducts,
  fetchAllProductsForAdmin,
  fetchOrders,
  fetchStockMovements,
  fetchStoreSettings,
  seedInitialCatalog,
} from './lib/firestoreService';
import { DEFAULT_STORE_SETTINGS, seedAsProducts } from './lib/seedData';
import {
  CartItem,
  Order,
  Product,
  StockMovement,
  StoreSettings,
} from './types/tokoku';

function TokokuApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('etalase');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [isPreviewCatalog, setIsPreviewCatalog] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [qrisOpen, setQrisOpen] = useState(false);
  const [qrisExistingOrder, setQrisExistingOrder] = useState<Order | null>(null);

  const [promoOpen, setPromoOpen] = useState(false);
  const [promoSelection, setPromoSelection] = useState<{
    product: Product;
    theme: PosterThemeId;
  } | null>(null);
  const hasShownPromoRef = useRef(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 2600);
  }, []);

  // Startup connection check & Auth state listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email === ADMIN_EMAIL) {
          setIsAdmin(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
            setIsAdmin(adminSnap.exists());
          } catch {
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadCatalogAndSettings = useCallback(
    async (adminFlag: boolean) => {
      setLoadingProducts(true);
      try {
        const [loadedProducts, loadedSettings] = await Promise.all([
          adminFlag ? fetchAllProductsForAdmin() : fetchActiveProducts(),
          fetchStoreSettings().catch(() => null),
        ]);

        if (loadedProducts.length > 0) {
          setProducts(loadedProducts);
          setIsPreviewCatalog(false);
        } else {
          setProducts(seedAsProducts());
          setIsPreviewCatalog(true);
        }

        if (loadedSettings) {
          setSettings(loadedSettings);
        } else {
          setSettings(DEFAULT_STORE_SETTINGS);
        }
      } catch (err) {
        console.error(err);
        setProducts(seedAsProducts());
        setIsPreviewCatalog(true);
      } finally {
        setLoadingProducts(false);
      }
    },
    [],
  );

  const loadOrdersAndMovements = useCallback(
    async (currentUser: User | null, adminFlag: boolean) => {
      if (!currentUser) {
        setOrders([]);
        setMovements([]);
        return;
      }
      setLoadingOrders(true);
      try {
        const [loadedOrders, loadedMovements] = await Promise.all([
          fetchOrders(currentUser.uid, adminFlag),
          adminFlag ? fetchStockMovements() : Promise.resolve([]),
        ]);
        setOrders(loadedOrders);
        setMovements(loadedMovements);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingOrders(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!authReady) return;
    loadCatalogAndSettings(isAdmin);
    loadOrdersAndMovements(user, isAdmin);
  }, [authReady, user, isAdmin, loadCatalogAndSettings, loadOrdersAndMovements]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      loadCatalogAndSettings(isAdmin),
      loadOrdersAndMovements(user, isAdmin),
    ]);
  }, [isAdmin, user, loadCatalogAndSettings, loadOrdersAndMovements]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Gagal masuk dengan Google. Pastikan popup diizinkan.');
      }
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setOrders([]);
    setMovements([]);
    showToast('Anda telah keluar dari akun.');
  }, [showToast]);

  const handleSeedCatalog = useCallback(async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      await seedInitialCatalog(user.uid);
      await refreshAll();
      showToast('36 menu Kantin Kejujuran berhasil disimpan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan katalog awal.');
    } finally {
      setSeeding(false);
    }
  }, [user, isAdmin, refreshAll, showToast]);

  const handleAddToCart = useCallback(
    (product: Product, qty = 1) => {
      if (product.stock <= 0) return;
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.qty + qty);
          return prev.map((item) =>
            item.productId === product.id
              ? { ...item, qty: nextQty, maxStock: product.stock, price: product.price }
              : item,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            sku: product.sku,
            name: product.name,
            weight: product.weight,
            price: product.price,
            qty: Math.min(product.stock, qty),
            maxStock: product.stock,
            imageUrl: product.imageUrl,
            imageKey: product.imageKey,
            category: product.category,
          },
        ];
      });
      showToast(`${product.name} ditambahkan ke keranjang.`);
    },
    [showToast],
  );

  // Show a random product poster popup once per visit after the splash screen fades out
  useEffect(() => {
    if (
      hasShownPromoRef.current ||
      showSplash ||
      loadingProducts ||
      products.length === 0 ||
      activeTab !== 'etalase' ||
      selectedProduct ||
      cartOpen ||
      qrisOpen
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const picked = pickRandomPromoSelection(products);
      if (picked) {
        hasShownPromoRef.current = true;
        setPromoSelection(picked);
        setPromoOpen(true);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [showSplash, loadingProducts, products, activeTab, selectedProduct, cartOpen, qrisOpen]);

  const handleBuyFromPromo = useCallback((product: Product) => {
    if (product.stock <= 0) {
      setPromoOpen(false);
      return;
    }
    setPromoOpen(false);
    setCart([
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        weight: product.weight,
        price: product.price,
        qty: 1,
        maxStock: product.stock,
        imageUrl: product.imageUrl,
        imageKey: product.imageKey,
        category: product.category,
      },
    ]);
    setCartOpen(false);
    setSelectedProduct(null);
    setActiveTab('etalase');
    setQrisExistingOrder(null);
    setQrisOpen(true);
  }, []);

  const handleUpdateCartQty = useCallback((productId: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((item) => item.productId !== productId);
      }
      return prev.map((item) =>
        item.productId === productId
          ? { ...item, qty: Math.min(item.maxStock, nextQty) }
          : item,
      );
    });
  }, []);

  const handleRemoveCartItem = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);

  const selectedProductCartQty = useMemo(() => {
    if (!selectedProduct) return 0;
    return cart.find((c) => c.productId === selectedProduct.id)?.qty || 0;
  }, [cart, selectedProduct]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F6] text-[#132220]">
      {showSplash && (
        <SplashScreen durationMs={1500} onFinish={() => setShowSplash(false)} />
      )}

      <AppTopHeader
        activeTab={activeTab}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1 pb-20">
        {activeTab === 'etalase' && (
          <StorefrontView
            products={products}
            loading={loadingProducts}
            isPreviewCatalog={isPreviewCatalog}
            isAdmin={isAdmin}
            seeding={seeding}
            onSeedCatalog={handleSeedCatalog}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onSelectProduct={setSelectedProduct}
            onOpenInventory={() => setActiveTab('inventory')}
          />
        )}

        {activeTab === 'pesanan' && (
          <OrdersView
            orders={orders}
            loading={loadingOrders}
            user={user}
            isAdmin={isAdmin}
            onSignIn={handleSignIn}
            onRefresh={() => loadOrdersAndMovements(user, isAdmin)}
            onOpenQrisModal={(order) => {
              setQrisExistingOrder(order);
              setQrisOpen(true);
            }}
            onGoStorefront={() => setActiveTab('etalase')}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            products={products}
            movements={movements}
            settings={settings}
            user={user}
            isAdmin={isAdmin}
            isPreviewCatalog={isPreviewCatalog}
            seeding={seeding}
            onSeedCatalog={handleSeedCatalog}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRefresh={refreshAll}
          />
        )}
      </main>

      <AppBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <ProductDetailModal
        product={selectedProduct}
        existingCartQty={selectedProductCartQty}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onProceedCheckout={() => {
          setCartOpen(false);
          setQrisExistingOrder(null);
          setQrisOpen(true);
        }}
      />

      <QrisCheckoutModal
        open={qrisOpen}
        items={cart}
        products={products}
        existingOrder={qrisExistingOrder}
        settings={settings}
        user={user}
        isAdmin={isAdmin}
        isPreviewCatalog={isPreviewCatalog}
        onClose={() => {
          setQrisOpen(false);
          setQrisExistingOrder(null);
        }}
        onSignIn={handleSignIn}
        onAddProductToCart={(product) => handleAddToCart(product, 1)}
        onOrderCreated={() => {
          loadOrdersAndMovements(user, isAdmin);
        }}
        onOrderUpdated={refreshAll}
        onClearCart={handleClearCart}
        onOpenOrders={() => setActiveTab('pesanan')}
      />

      <PromoPopupModal
        open={promoOpen}
        product={promoSelection?.product || null}
        theme={promoSelection?.theme || 'flash_red'}
        onClose={() => setPromoOpen(false)}
        onBuyNow={handleBuyFromPromo}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 text-sm font-medium text-white bg-[#132220] rounded-xl shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TokokuApp />
    </ErrorBoundary>
  );
}
