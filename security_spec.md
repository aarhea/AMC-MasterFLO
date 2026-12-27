# Security Specification — AMC MasterFLO Firestore Rules

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `users/{userId}` contains candidate PII (`email`, `displayName`). Only the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may `get`, `create`, `update`, or `delete` their own profile. No cross-user reads or blanket `list` access on `/users`.
2. **Master Gate for Subcollections**: Every document in `users/{userId}/answers/{questionId}` and `users/{userId}/srsQueue/{itemId}` belongs strictly to the parent user document at `users/{userId}`. Access requires both matching `userId == request.auth.uid`, `resource.data.ownerId == request.auth.uid`, and `exists(/databases/$(database)/documents/users/$(userId))`.
3. **Immutable Identity & Creation Timestamps**: `uid`, `ownerId`, `questionId`, `itemId`, and `createdAt` cannot be modified on update.
4. **Server Timestamp Integrity**: `createdAt`, `updatedAt`, and `answeredAt` must strictly equal `request.time`.
5. **Bounded Data Shapes (Anti-DoS / Denial-of-Wallet)**: Every string has a strict `.size()` ceiling matching `firebase-blueprint.json`, every array is bounded (`completedDays <= 7`, `flaggedIds <= 200`, `completedStationIds <= 50`) with first-element type validation, and all IDs match `^[a-zA-Z0-9_\-]+$`.
6. **Zero Shadow Fields**: `hasAll` + `hasOnly` on `create`, and action-based `diff().affectedKeys().hasOnly(...)` on `update` wrapped inside `isValid*()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Cross-user PII Read**: User B executes `get /users/userA`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create /users/userA`.
3. **Shadow Field Injection**: User A attempts `create /users/userA` with an extra field `"role": "admin"`.
4. **UID Spoofing on Create**: User A attempts `create /users/userA` with `"uid": "userB"`.
5. **ID Poisoning**: User A attempts `create /users/bad$id!with*symbols` or a 200-char ID.
6. **Forged Timestamp**: User A attempts `create /users/userA` with client-supplied `createdAt` in the past.
7. **Immutable Field Mutation**: User A attempts `update /users/userA` modifying `createdAt` or `uid`.
8. **Negative/Overflow XP Poisoning**: User A attempts `update /users/userA` with `"xp": -500` or `"xp": 99999999`.
9. **Oversized Array Poisoning**: User A attempts `update /users/userA` with 250 items in `flaggedIds`.
10. **Invalid MCQ Enum Option**: User A attempts `create /users/userA/answers/q1` with `"selected": "Z"`.
11. **Orphaned Subcollection Write**: User A attempts `create /users/userA/answers/q1` before `/users/userA` exists.
12. **Unscoped List Query on `/users`**: User A executes `list /users` to scrape other candidates' emails.
