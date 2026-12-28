# Security Specification — CrediControl Firestore Rules

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document lives under `/users/{userId}/...`. Only the authenticated, verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may read, list, create, update, or delete their own records.
2. **No Sensitive Card Secrets**: Cards only store `lastFour` (`^[0-9]{4}$`). Full PAN, CVV, PIN, and banking passwords are strictly prohibited by schema (`hasOnly(...)`).
3. **Referential Integrity**: Every `Expense`, `Payment`, and `BankStatement` must reference an existing `cardId` owned by the same `userId` (`exists(/databases/$(database)/documents/users/$(userId)/cards/$(incoming().cardId))`).
4. **Immutable Fields**: `ownerId` and `createdAt` can never change on update. `cardId` cannot be reassigned on existing `statements`.
5. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Bounded Payloads**: Every string enforces `size() <= max` and IDs enforce `^[a-zA-Z0-9_\-]+$`. Monetary values must be numeric and positive (or `>= 0` where appropriate).

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user read**: Authenticated User A tries to `get` `/users/{userB}/cards/card1`.
2. **Cross-user list**: Authenticated User A tries to `list` `/users/{userB}/expenses`.
3. **Identity spoofing on create**: User A creates `/users/{userA}/cards/c1` with `ownerId: userB`.
4. **Shadow field injection (CVV leak)**: User A creates a card including extra field `cvv: "123"` or `fullNumber: "4111111111111111"`.
5. **Full card number in lastFour**: User A creates a card with `lastFour: "4111111111111111"`.
6. **Orphaned expense**: User A creates an expense pointing to `cardId: "nonexistent-card"`.
7. **Unverified email write**: User A with `email_verified: false` tries to create a payment.
8. **Negative payment amount**: User A tries to create a payment with `amount: -500`.
9. **Client timestamp forgery**: User A creates an expense with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Immutable ownerId mutation**: User A updates a card changing `ownerId` to `userB`.
11. **Oversized notes DoW**: User A updates an expense with `notes` containing 10,000 characters.
12. **Path ID poisoning**: User A creates a card at `/users/{userA}/cards/bad$id%with spaces!`.
