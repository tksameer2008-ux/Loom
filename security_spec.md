# Security Specification — Loom Chat

## 1. Data Invariants
1. Every document under `/users/{userId}/**` belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every `Conversation`, `Message`, and `UserPreferences` document carries an immutable `ownerId` strictly equal to `request.auth.uid` and the path `{userId}`.
3. A `Message` cannot be created or updated unless its parent `Conversation` exists and is owned by `request.auth.uid`, and `message.conversationId == conversationId`.
4. No base64 media payloads or unbounded arrays are permitted; `sources` is capped at 20 items, `attachments` is capped at 4 items, `content` at 50,000 chars, `thought` at 16,000 chars, `title` at 120 chars, and `customInstructions` at 2,000 chars.
5. `createdAt` is immutable and must equal `request.time` on creation; `updatedAt` must equal `request.time` on every create/update.
6. Only allowlisted keys are permitted on create (`hasAll` + `hasOnly`) and on update (`affectedKeys().hasOnly(...)`).
7. All document IDs (`userId`, `conversationId`, `messageId`, `settingId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user conversation read**: User B attempts `get /users/userA/conversations/conv1` -> `PERMISSION_DENIED`.
2. **Cross-user conversation list**: User B attempts `list /users/userA/conversations` -> `PERMISSION_DENIED`.
3. **Identity spoofing on create**: User A creates `/users/userA/conversations/conv1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow field injection on create**: User A creates a conversation with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Shadow field injection on update**: User A updates a conversation with `{ title: "Hi", updatedAt: serverTimestamp(), hacked: true }` -> `PERMISSION_DENIED`.
6. **Immutable timestamp tampering**: User A updates `createdAt` on an existing conversation -> `PERMISSION_DENIED`.
7. **Client-forged timestamp**: User A creates a message with a hardcoded past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Orphaned message creation**: User A creates a message under a non-existent `conversationId` -> `PERMISSION_DENIED`.
9. **Path poisoning ID**: User A creates a conversation with ID containing `$` or length > 128 chars -> `PERMISSION_DENIED`.
10. **Value poisoning (oversized content)**: User A creates a message with `content` > 50,000 characters -> `PERMISSION_DENIED`.
11. **Array overflow poisoning**: User A creates a message with `attachments` containing 5 items (limit 4) -> `PERMISSION_DENIED`.
12. **Unverified email write**: Authenticated user with `email_verified: false` tries to create a conversation -> `PERMISSION_DENIED`.
