import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizeId } from './format';
import { DEFAULT_STORE_SETTINGS, INITIAL_SNACK_PRODUCTS } from './seedData';
import {
  FIELD_LIMITS,
  Order,
  OrderItem,
  Product,
  ProductInput,
  StockMovement,
  StockMovementType,
  StoreSettings,
} from '../types/tokoku';

function validateProductInput(input: ProductInput): ProductInput {
  const sku = input.sku.trim().toUpperCase();
  const name = input.name.trim();
  const description = input.description.trim();
  const weight = input.weight.trim();
  const price = Math.round(Number(input.price));
  const stock = Math.round(Number(input.stock));
  const minStock = Math.round(Number(input.minStock));

  if (sku.length < FIELD_LIMITS.SKU_MIN || sku.length > FIELD_LIMITS.SKU_MAX || !FIELD_LIMITS.SKU_REGEX.test(sku)) {
    throw new Error('Kode SKU harus 2–32 karakter (huruf kapital, angka, atau tanda hubung).');
  }
  if (name.length < FIELD_LIMITS.NAME_MIN || name.length > FIELD_LIMITS.NAME_MAX) {
    throw new Error('Nama produk harus antara 2–100 karakter.');
  }
  if (description.length < FIELD_LIMITS.DESC_MIN || description.length > FIELD_LIMITS.DESC_MAX) {
    throw new Error('Deskripsi produk harus antara 4–400 karakter.');
  }
  if (!weight || weight.length > FIELD_LIMITS.WEIGHT_MAX) {
    throw new Error('Berat/isi bersih wajib diisi (maks. 32 karakter).');
  }
  if (!Number.isFinite(price) || price < FIELD_LIMITS.PRICE_MIN || price > FIELD_LIMITS.PRICE_MAX) {
    throw new Error('Harga jual harus di antara Rp1.000 hingga Rp5.000.000.');
  }
  if (!Number.isFinite(stock) || stock < FIELD_LIMITS.STOCK_MIN || stock > FIELD_LIMITS.STOCK_MAX) {
    throw new Error('Stok awal harus berupa bilangan bulat minimal 0.');
  }
  if (!Number.isFinite(minStock) || minStock < 0 || minStock > FIELD_LIMITS.MIN_STOCK_MAX) {
    throw new Error('Batas minimum stok harus antara 0 hingga 10.000.');
  }

  return {
    sku,
    name,
    category: input.category,
    description,
    weight,
    price,
    stock,
    minStock,
    imageKey: (input.imageKey || 'typo_gurih').slice(0, 64),
    imageUrl: (input.imageUrl || '').slice(0, 300),
    isActive: Boolean(input.isActive),
    isFeatured: Boolean(input.isFeatured),
  };
}

export async function fetchActiveProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('isActive', '==', true), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sku.localeCompare(b.sku));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProductsForAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .sort((a, b) => a.sku.localeCompare(b.sku));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  const path = 'store_settings/qris';
  try {
    const snap = await getDoc(doc(db, 'store_settings', 'qris'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreSettings(
  input: Omit<StoreSettings, 'updatedAt' | 'updatedBy'>,
  uid: string,
): Promise<void> {
  const storeName = input.storeName.trim().toUpperCase();
  const merchantCity = input.merchantCity.trim().toUpperCase();
  const nmid = input.nmid.trim().toUpperCase();
  const merchantPan = input.merchantPan.replace(/\s+/g, '');
  const merchantCategoryCode = input.merchantCategoryCode.trim();
  const defaultMinStock = Math.round(Number(input.defaultMinStock));

  if (storeName.length < FIELD_LIMITS.STORE_NAME_MIN || storeName.length > FIELD_LIMITS.STORE_NAME_MAX) {
    throw new Error('Nama merchant QRIS harus 2–60 karakter.');
  }
  if (merchantCity.length < FIELD_LIMITS.CITY_MIN || merchantCity.length > FIELD_LIMITS.CITY_MAX) {
    throw new Error('Kota merchant harus 2–40 karakter.');
  }
  if (!FIELD_LIMITS.NMID_REGEX.test(nmid)) {
    throw new Error('NMID hanya boleh huruf kapital, angka, dan tanda hubung.');
  }
  if (!FIELD_LIMITS.PAN_REGEX.test(merchantPan) || merchantPan.length < 8 || merchantPan.length > 32) {
    throw new Error('Merchant PAN harus berupa 8–32 digit angka.');
  }
  if (!FIELD_LIMITS.MCC_REGEX.test(merchantCategoryCode)) {
    throw new Error('MCC harus tepat 4 digit angka (contoh: 5411).');
  }
  if (!Number.isFinite(defaultMinStock) || defaultMinStock < 1 || defaultMinStock > 500) {
    throw new Error('Default stok minimum harus 1–500 unit.');
  }

  const path = 'store_settings/qris';
  try {
    await setDoc(doc(db, 'store_settings', 'qris'), {
      storeName,
      merchantCity,
      nmid,
      merchantPan,
      merchantCategoryCode,
      defaultMinStock,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialCatalog(ownerId: string): Promise<void> {
  const path = 'products';
  try {
    const batch = writeBatch(db);
    for (const item of INITIAL_SNACK_PRODUCTS) {
      const ref = doc(db, 'products', item.id);
      const { id, ...data } = item;
      batch.set(ref, {
        ...data,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (data.stock > 0) {
        const movRef = doc(db, 'stock_movements', `init-${id}`);
        batch.set(movRef, {
          productId: id,
          productName: data.name,
          sku: data.sku,
          type: 'initial',
          quantityDelta: data.stock,
          previousStock: 0,
          newStock: data.stock,
          note: 'Menu Kantin Kejujuran Informa Cinere',
          actorId: ownerId,
          createdAt: serverTimestamp(),
        });
      }
    }

    batch.set(doc(db, 'store_settings', 'qris'), {
      storeName: DEFAULT_STORE_SETTINGS.storeName,
      merchantCity: DEFAULT_STORE_SETTINGS.merchantCity,
      nmid: DEFAULT_STORE_SETTINGS.nmid,
      merchantPan: DEFAULT_STORE_SETTINGS.merchantPan,
      merchantCategoryCode: DEFAULT_STORE_SETTINGS.merchantCategoryCode,
      defaultMinStock: DEFAULT_STORE_SETTINGS.defaultMinStock,
      updatedAt: serverTimestamp(),
      updatedBy: ownerId,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createProduct(rawInput: ProductInput, ownerId: string): Promise<string> {
  const input = validateProductInput(rawInput);
  const id = sanitizeId(`${input.sku.toLowerCase()}-${Date.now().toString(36)}`);
  const path = `products/${id}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), {
      ...input,
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.stock > 0) {
      const movId = sanitizeId(`init-${id}`);
      batch.set(doc(db, 'stock_movements', movId), {
        productId: id,
        productName: input.name,
        sku: input.sku,
        type: 'initial',
        quantityDelta: input.stock,
        previousStock: 0,
        newStock: input.stock,
        note: 'Penambahan produk baru',
        actorId: ownerId,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductDetails(
  product: Product,
  rawInput: ProductInput,
  actorId: string,
): Promise<void> {
  const input = validateProductInput(rawInput);
  const path = `products/${product.id}`;

  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'products', product.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Produk tidak ditemukan di database.');
      }
      const prevStock = Number(snap.data().stock ?? 0);
      const delta = input.stock - prevStock;

      tx.update(ref, {
        ...input,
        updatedAt: serverTimestamp(),
      });

      if (delta !== 0) {
        const movId = sanitizeId(`adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
        tx.set(doc(db, 'stock_movements', movId), {
          productId: product.id,
          productName: input.name,
          sku: input.sku,
          type: delta > 0 ? 'restock' : 'adjustment',
          quantityDelta: delta,
          previousStock: prevStock,
          newStock: input.stock,
          note: 'Koreksi dari edit produk',
          actorId,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Produk tidak ditemukan')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustProductStock(
  product: Product,
  quantityDelta: number,
  type: StockMovementType,
  note: string,
  actorId: string,
): Promise<number> {
  const delta = Math.round(quantityDelta);
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('Perubahan stok tidak boleh bernilai 0.');
  }

  const cleanNote = note.trim().slice(0, FIELD_LIMITS.MOVEMENT_NOTE_MAX);
  const path = `products/${product.id}`;

  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'products', product.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Produk tidak ditemukan.');
      }
      const prev = Number(snap.data().stock ?? 0);
      const next = prev + delta;
      if (next < 0) {
        throw new Error(`Stok tidak cukup. Tersedia saat ini: ${prev} unit.`);
      }
      if (next > FIELD_LIMITS.STOCK_MAX) {
        throw new Error('Jumlah stok melebihi batas maksimum.');
      }

      tx.update(ref, {
        stock: next,
        updatedAt: serverTimestamp(),
      });

      const movId = sanitizeId(`mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
      tx.set(doc(db, 'stock_movements', movId), {
        productId: product.id,
        productName: String(snap.data().name || product.name),
        sku: String(snap.data().sku || product.sku),
        type,
        quantityDelta: delta,
        previousStock: prev,
        newStock: next,
        note: cleanNote,
        actorId,
        createdAt: serverTimestamp(),
      });

      return next;
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Stok tidak cukup') || error.message.includes('tidak ditemukan') || error.message.includes('batas maksimum'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createQrisOrder(params: {
  orderNumber: string;
  buyerId: string;
  customerName: string;
  customerNote: string;
  items: OrderItem[];
  totalItems: number;
  totalAmount: number;
  paymentRef: string;
  qrisPayload: string;
}): Promise<string> {
  const customerName = params.customerName.trim();
  const customerNote = params.customerNote.trim().slice(0, FIELD_LIMITS.NOTE_MAX);
  if (customerName.length < FIELD_LIMITS.CUSTOMER_NAME_MIN || customerName.length > FIELD_LIMITS.CUSTOMER_NAME_MAX) {
    throw new Error('Nama pemesan wajib diisi (2–80 karakter).');
  }
  if (params.items.length < 1 || params.items.length > 20) {
    throw new Error('Jumlah jenis produk per pesanan harus 1–20 item.');
  }

  const orderId = sanitizeId(params.orderNumber.toLowerCase() + '-' + Math.random().toString(36).slice(2, 6));
  const path = `orders/${orderId}`;

  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderNumber: params.orderNumber,
      buyerId: params.buyerId,
      customerName,
      customerNote,
      items: params.items.map((item) => ({
        productId: item.productId,
        name: item.name.slice(0, 100),
        price: Math.round(item.price),
        qty: Math.round(item.qty),
      })),
      totalItems: Math.round(params.totalItems),
      totalAmount: Math.round(params.totalAmount),
      paymentMethod: 'QRIS',
      paymentRef: params.paymentRef,
      qrisPayload: params.qrisPayload.slice(0, 512),
      status: 'pending_qris',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markOrderAwaitingConfirmation(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'awaiting_confirmation',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmOrderPaidAndDeductStock(order: Order, actorId: string): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Pesanan tidak ditemukan.');
      }
      const freshOrder = orderSnap.data() as Omit<Order, 'id'>;
      if (freshOrder.status === 'paid' || freshOrder.status === 'completed' || freshOrder.status === 'cancelled') {
        throw new Error('Status pesanan ini sudah final atau lunas.');
      }

      // All reads BEFORE writes
      const productSnaps = await Promise.all(
        freshOrder.items.map((item) => tx.get(doc(db, 'products', item.productId))),
      );

      const updates: Array<{
        productId: string;
        productName: string;
        sku: string;
        prev: number;
        next: number;
        qty: number;
      }> = [];

      for (let i = 0; i < freshOrder.items.length; i += 1) {
        const item = freshOrder.items[i];
        const snap = productSnaps[i];
        if (!snap.exists()) {
          throw new Error(`Produk "${item.name}" sudah tidak tersedia di database.`);
        }
        const prev = Number(snap.data().stock ?? 0);
        if (prev < item.qty) {
          throw new Error(`Stok "${item.name}" tidak cukup (tersisa ${prev}, dipesan ${item.qty}).`);
        }
        updates.push({
          productId: item.productId,
          productName: String(snap.data().name || item.name),
          sku: String(snap.data().sku || 'SKU'),
          prev,
          next: prev - item.qty,
          qty: item.qty,
        });
      }

      // Perform atomic writes
      for (const u of updates) {
        tx.update(doc(db, 'products', u.productId), {
          stock: u.next,
          updatedAt: serverTimestamp(),
        });

        const movId = sanitizeId(`sale-${order.id}-${u.productId}`).slice(0, 120);
        tx.set(doc(db, 'stock_movements', movId), {
          productId: u.productId,
          productName: u.productName,
          sku: u.sku,
          type: 'sale',
          quantityDelta: -u.qty,
          previousStock: u.prev,
          newStock: u.next,
          note: `Pesanan ${freshOrder.orderNumber}`,
          actorId,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: 'paid',
        paidAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Stok "') ||
        error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah final') ||
        error.message.includes('tidak tersedia'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function toMillis(ts: Timestamp | null | undefined): number {
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

export async function fetchOrders(uid: string, isAdminUser: boolean): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(60))
      : query(collection(db, path), where('buyerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStockMovements(): Promise<StockMovement[]> {
  const path = 'stock_movements';
  try {
    const q = query(collection(db, path), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
