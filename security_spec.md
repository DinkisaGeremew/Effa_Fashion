# Effa Fashion Security Specification

## 1. Data Invariants
1. A `Product` or `Category` or `Coupon` can only be created, modified, or deleted by a verified Administrator (`isAdmin()`).
2. A `UserProfile` document under `/users/{userId}` can only be read or modified by that authenticated verified owner (`request.auth.uid == userId`) or an Administrator. Users cannot self-assign `role: "admin"` during registration or profile updates.
3. A `WishlistItem` under `/users/{userId}/wishlist/{productId}` belongs strictly to `{userId}` and requires the referenced `/products/{productId}` document to exist.
4. An `Order` under `/orders/{orderId}` contains customer PII (`customerEmail`, `customerPhone`, `shippingAddress`). It can only be created by a verified user with `userId == request.auth.uid`, read/listed only by the order owner or an Admin, and terminal order states (`delivered`, `cancelled`) cannot be modified by non-admins.
5. A `Review` under `/reviews/{reviewId}` requires `userId == request.auth.uid`, `rating` between `1` and `5`, and an existing `/products/{productId}`.
6. `Inquiry` and `NewsletterSubscription` records require `userId == request.auth.uid` on creation and can only be listed by Admins (or read by owner).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Privilege Escalation on User Create**: `{ uid: "u1", displayName: "Eve", email: "eve@x.com", role: "admin", createdAt: request.time, updatedAt: request.time }` -> Rejected (`role == 'customer'` enforced).
2. **Shadow Field Injection on Order**: Adding `isPaidOverride: true` to `/orders/{id}` -> Rejected by `data.keys().hasOnly(...)`.
3. **IDOR List Scrape on Orders**: Authenticated user calls `getDocs(collection(db, 'orders'))` without `where('userId', '==', uid)` -> Rejected by `allow list: if isAdmin() || (isVerifiedUser() && resource.data.userId == request.auth.uid)`.
4. **ID Poisoning (1.5KB Document ID)**: Creating `/orders/<200-char-string>` -> Rejected by `isValidId(orderId)`.
5. **Unverified Email Spoofing**: Admin email with `email_verified: false` -> Rejected by `isVerifiedUser()`.
6. **Price Tampering on Product**: Regular customer attempts `updateDoc(doc(db, 'products/p1'), { priceEtb: 1 })` -> Rejected by `isAdmin()`.
7. **Review Rating Overflow**: Creating a review with `rating: 99` -> Rejected (`rating >= 1 && rating <= 5`).
8. **Impersonated Review Author**: Creating a review with `userId: "victim-uid"` -> Rejected (`data.userId == request.auth.uid`).
9. **Terminal State Mutation**: Non-admin updating an order whose `orderStatus == 'delivered'` -> Rejected by terminal lock.
10. **Immutable Field Modification**: Updating `createdAt` or `userId` on an existing order -> Rejected (`incoming().createdAt == existing().createdAt`).
11. **Denial-of-Wallet Oversized String**: Submitting a 50KB `message` in `/inquiries` -> Rejected (`message.size() <= 2000`).
12. **Client Timestamp Forgery**: Creating a document with backdated `createdAt` instead of `request.time` -> Rejected (`incoming().createdAt == request.time`).
