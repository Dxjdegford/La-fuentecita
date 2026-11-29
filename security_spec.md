# La fuentecita — Firestore Security Specification

## 1. Data Invariants
1. **Catch-all Default Deny**: Every unmatched path is denied read and write access (`allow read, write: if false;`).
2. **Verified Identity**: All authenticated staff operations require `request.auth != null` AND `request.auth.token.email_verified == true`.
3. **RBAC & No Self-Escalation**: Only verified `admin` users (including bootstrapped admin `dxjdegford@gmail.com`) can create, edit roles/active status, or delete entries in `/staff_members/{memberId}`. Regular users can only update their own `lastLoginAt` and `updatedAt` timestamps and cannot alter `role`, `active`, `email`, `createdAt`, or `createdByUid`.
4. **PII Isolation**: `/staff_members/{memberId}` contains emails and names; `get` is strictly limited to the matching user or an `admin`, and `list` is restricted to the bootstrapped admin or `resource.data.email == myEmail()` (zero `get()`/`exists()` inside `allow list`).
5. **QR/NFC Customer Window Isolation**: `/public_payment_links/{tokenId}` forbids `list` completely (`allow list: if false;`) and allows `get` only when `tokenId` is a valid high-entropy token (`size >= 16`) and `resource.data.qrNfcEnabled == true`. Only `admin` or `gerente` can create, update, or delete payment links.
6. **Strict Schema & Server Timestamps**: Every write enforces `keys().hasAll(...)` + `keys().hasOnly(...)`, exact field types, string `.size()` bounds, regex patterns, and `request.time` server timestamps (`createdAt == request.time`, `updatedAt == request.time`, immutable `createdAt` and `createdByUid`).

## 2. "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Staff Read**: Unauthenticated client requests `get` or `list` on `/staff_members` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email_verified: false` and email `dxjdegford@gmail.com` attempts read/write -> `PERMISSION_DENIED`.
3. **Self-Role Escalation on Create**: Non-admin user attempts `create` in `/staff_members/attacker_gmail_com` with `role: "admin"` -> `PERMISSION_DENIED`.
4. **Self-Role Escalation on Update**: An `operador` updates their own `/staff_members` document with `role: "admin"` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: An `operador` attempts `get` on another user's `/staff_members/{otherId}` -> `PERMISSION_DENIED`.
6. **Ghost Field / Shadow Update**: Admin sends extra undeclared field `isSuperUser: true` to `/payment_settings/current` -> `PERMISSION_DENIED`.
7. **Forged Timestamp**: Admin sends a client-fabricated past `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Admin attempts to change `createdAt` or `createdByUid` on `/staff_members/{memberId}` update -> `PERMISSION_DENIED`.
9. **Public Link Enumeration (`list`)**: Anonymous customer runs `getDocs(collection(db, 'public_payment_links'))` -> `PERMISSION_DENIED`.
10. **Paused QR/NFC Read**: Anonymous customer runs `getDoc` on `/public_payment_links/{tokenId}` when `qrNfcEnabled == false` -> `PERMISSION_DENIED`.
11. **Operador Payment Write**: Authenticated `operador` attempts to overwrite CLABE in `/payment_settings/current` or `/public_payment_links/{tokenId}` -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized String**: Authenticated manager sends a 500-character `clabe` or invalid `accessToken` to `/payment_settings/current` -> `PERMISSION_DENIED`.
