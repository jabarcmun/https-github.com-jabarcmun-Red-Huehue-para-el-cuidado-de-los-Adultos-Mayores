# Red Huehuetl — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Verified Identity Required**: Every Firestore read and write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **PII Isolation**: Email, phone numbers, WhatsApp, home address, and emergency notes live exclusively in `/users/{userId}/private/info`, accessible only by `request.auth.uid == userId` or verified admin.
3. **Care Circle Membership Master Gate**: All subcollections under `/circles/{circleId}` (`members`, `alerts`, `messages`, `visits`, `meetings`, `culturalEvents`) require the caller to be the circle's `ownerUid` or listed in the parent circle's `memberUids` (max 10 members).
4. **Immutable Ownership & Temporal Integrity**: `ownerUid`, `authorUid`, `uid`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on update.
5. **Terminal State Locking**:
   - `CareAlert` with `status == 'resolved'` cannot be mutated by non-admin members.
   - `CareVisit` with `status == 'completed'` or `'cancelled'` cannot be mutated by non-admin members.
   - `CareMeeting` with `status == 'ended'` cannot be mutated by non-admin members.
6. **Zero `get()`/`exists()` in `allow list`**: Every `allow list` rule evaluates `resource.data.ownerUid == request.auth.uid || request.auth.uid in resource.data.memberUids` directly against document fields.

## 2. The "Dirty Dozen" Attack Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Alert Write**: Unauthenticated request creating `/circles/c1/alerts/a1`.
2. **Unverified Email Spoof**: Authenticated request with `email_verified: false` attempting admin or circle write.
3. **Cross-User PII Snooping**: User B reading `/users/userA/private/info`.
4. **Shadow Field Injection**: Creating an alert with an extra unexpected key `isAdminOverride: true`.
5. **Identity Spoofing on Message**: User B creating a message with `authorUid: "userA"`.
6. **ID Poisoning (Oversized Path ID)**: Creating an alert with a 300-char ID or invalid characters `../etc/passwd`.
7. **Timestamp Forgery**: Creating a visit with backdated client `createdAt` instead of `request.time`.
8. **Immortal Field Mutation**: Updating an alert and attempting to change `ownerUid` or `createdAt`.
9. **Terminal State Bypass**: Updating a `CareAlert` whose existing `status` is `'resolved'` back to `'active'`.
10. **Array Overflow DoS**: Creating a `CareCircle` with 15 `memberUids` (exceeding max 10 limit).
11. **Unscoped List Query Scraping**: Listing `/circles/c1/messages` without belonging to `ownerUid` or `memberUids`.
12. **Type Poisoning on Update**: Updating `CareVisit` `status` with a boolean `true` or 5KB string instead of allowed enum.
