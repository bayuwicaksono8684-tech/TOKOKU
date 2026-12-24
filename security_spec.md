# Tokoku Security Specification

## 1. Data Invariants
1. Only verified admins (`bayu.wicaksono8684@gmail.com` with `email_verified == true` or UIDs listed in `/admins/{uid}`) may create, update, or delete `/products/{productId}`, write `/store_settings/{settingId}`, read/create `/stock_movements/{movementId}`, or confirm/complete orders.
2. Public visitors may read active storefront products (`/products/{productId}` where `isActive == true`) and merchant QRIS display configuration (`/store_settings/qris`), with zero PII exposed.
3. Authenticated verified users may create orders in `/orders/{orderId}` strictly with `buyerId == request.auth.uid`, `status == 'pending_qris'`, `paymentMethod == 'QRIS'`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
4. Order list and get queries are strictly scoped to `isAdmin() || resource.data.buyerId == request.auth.uid`.
5. Terminal order states (`completed`, `cancelled`) are locked against further updates.
6. Stock movement logs (`/stock_movements/{movementId}`) are append-only by admins referencing an existing `/products/{productId}` document; updates and deletes are forbidden.

## 2. The "Dirty Dozen" Payloads
1. **Unverified Admin Spoof**: `email == 'bayu.wicaksono8684@gmail.com'`, `email_verified == false` attempting product create -> DENIED.
2. **Shadow Field Injection on Product**: Valid product create plus `discountOverride: 99` -> DENIED (`hasOnly`).
3. **Oversized Document ID Poisoning**: Product create with 200-char ID or spaces/slashes -> DENIED (`isValidId`).
4. **Negative Price / Stock Tampering**: Product create/update with `price: -5000` or `stock: -1` -> DENIED.
5. **Cross-User Order Spoofing**: Authenticated user A creating order with `buyerId: 'user-B'` -> DENIED.
6. **Direct Paid Status Bypass**: Buyer creating order with `status: 'paid'` -> DENIED.
7. **Unauthorized Order Read/List**: Non-admin querying orders belonging to another buyer -> DENIED.
8. **Buyer Tampering Order Total**: Buyer updating `totalAmount` on their existing order -> DENIED (`affectedKeys().hasOnly`).
9. **Terminal State Mutation**: Attempting to move a `completed` or `cancelled` order back to `pending_qris` -> DENIED.
10. **Forged Timestamp**: Creating order or product with client-side timestamp instead of `request.time` -> DENIED.
11. **Non-Admin Stock Movement Write**: Customer attempting to insert fake restock entry in `/stock_movements` -> DENIED.
12. **Orphaned Stock Movement**: Admin creating stock movement referencing non-existent `productId` -> DENIED (`exists()`).
