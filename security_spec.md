# TRADER 555 AI — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Environment Isolation**: Every paper account, order, and position MUST have `environment == 'PAPER'`. No client write can set `environment` to `'LIVE'`.
2. **User Isolation & PII Protection**: All user records under `/users/{userId}/**` are strictly readable and writable only by the owning verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified admin (`isAdmin()`).
3. **Immutable Append-Only Ledgers**: Documents in `paperTransactions` and `auditLogs` cannot be updated or deleted by any non-admin client after creation.
4. **No Self-Assigned Privileges**: Users cannot set or escalate `role` to `ADMIN` or `SUPER_ADMIN` or modify `/admins/{userId}`.
5. **Server Timestamp Integrity**: `createdAt` and `updatedAt` fields must match `request.time` on creation/update.
6. **ID Poisoning & Shadow Field Defense**: Every single-document ID passes `isValidId()`, every string has explicit `.size()` bounds, and every create/update enforces `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.
7. **Zero Plaintext Broker Secrets**: `/users/{userId}/brokerConnections/{connId}` stores metadata only (`provider`, `label`, `environment`, `status`); raw API keys are never written to Firestore or exposed to browser JS.

## 2. The "Dirty Dozen" Attack Payloads
1. Cross-user read of `/users/victimUid/private/profile`
2. Cross-user write to `/users/victimUid/paperOrders/order1`
3. Privilege escalation setting `role: "SUPER_ADMIN"` on own `/users/{uid}/private/profile`
4. Unverified admin email spoof (`email: "nyirahabimanamarieclaire1@gmail.com", email_verified: false`)
5. Paper-to-Live bypass creating a paperOrder with `environment: "LIVE"`
6. Shadow field injection adding `isVerified: true` on `paperAccounts`
7. Tampering with immutable ledger (`update` or `delete` on `paperTransactions`)
8. Tampering with audit trail (`update` or `delete` on `auditLogs`)
9. Forging client timestamp (`createdAt: "2020-01-01T00:00:00Z"` != `request.time`)
10. ID poisoning with 500-char symbol/order ID containing special chars
11. Unauthorized write to `/systemSettings/global` by non-admin user
12. Creating `paperOrder` with negative quantity or wrong field type (`quantity: "1000"`)
