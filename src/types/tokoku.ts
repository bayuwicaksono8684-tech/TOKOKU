import { Timestamp } from 'firebase/firestore';

export type SnackCategory =
  | 'Mie Cup'
  | 'Mie Instan'
  | 'Wafer & Cokelat'
  | 'Snack Gurih'
  | 'Kopi & Teh'
  | 'Sambal & Bumbu';

export const SNACK_CATEGORIES: SnackCategory[] = [
  'Mie Cup',
  'Mie Instan',
  'Wafer & Cokelat',
  'Snack Gurih',
  'Kopi & Teh',
  'Sambal & Bumbu',
];

export type OrderStatus =
  | 'pending_qris'
  | 'awaiting_confirmation'
  | 'paid'
  | 'completed'
  | 'cancelled';

export type StockMovementType = 'restock' | 'sale' | 'adjustment' | 'initial';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: SnackCategory;
  description: string;
  weight: string;
  price: number;
  stock: number;
  minStock: number;
  imageKey: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ProductInput {
  sku: string;
  name: string;
  category: SnackCategory;
  description: string;
  weight: string;
  price: number;
  stock: number;
  minStock: number;
  imageKey: string;
  imageUrl: string;
  isActive: boolean;
  isFeatured: boolean;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  weight: string;
  price: number;
  qty: number;
  maxStock: number;
  imageUrl: string;
  imageKey: string;
  category: SnackCategory;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  buyerId: string;
  customerName: string;
  customerNote: string;
  items: OrderItem[];
  totalItems: number;
  totalAmount: number;
  paymentMethod: 'QRIS';
  paymentRef: string;
  qrisPayload: string;
  status: OrderStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  paidAt?: Timestamp | null;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: StockMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  note: string;
  actorId: string;
  createdAt: Timestamp | null;
}

export interface StoreSettings {
  storeName: string;
  merchantCity: string;
  nmid: string;
  merchantPan: string;
  merchantCategoryCode: string;
  defaultMinStock: number;
  updatedAt: Timestamp | null;
  updatedBy: string;
}

// Validation constants synced verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  SKU_REGEX: /^[A-Z0-9-]+$/,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  NMID_REGEX: /^[A-Z0-9-]+$/,
  PAN_REGEX: /^[0-9]+$/,
  MCC_REGEX: /^[0-9]{4}$/,
  SKU_MIN: 2,
  SKU_MAX: 32,
  NAME_MIN: 2,
  NAME_MAX: 100,
  DESC_MIN: 4,
  DESC_MAX: 400,
  WEIGHT_MAX: 32,
  PRICE_MIN: 1000,
  PRICE_MAX: 5000000,
  STOCK_MIN: 0,
  STOCK_MAX: 100000,
  MIN_STOCK_MAX: 10000,
  CUSTOMER_NAME_MIN: 2,
  CUSTOMER_NAME_MAX: 80,
  NOTE_MAX: 240,
  MOVEMENT_NOTE_MAX: 200,
  STORE_NAME_MIN: 2,
  STORE_NAME_MAX: 60,
  CITY_MIN: 2,
  CITY_MAX: 40,
};
