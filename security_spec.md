# Vibeyy Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A public `users/{userId}` document never contains PII (`email`, phone, address). Email lives exclusively in `userSecrets/{userId}`, readable and writable only by `request.auth.uid == userId`.
2. A `usernames/{username}` reservation guarantees handle uniqueness; its `uid` must match `request.auth.uid` on creation and may only be deleted by the owning user.
3. A `reels/{reelId}` document must have `authorId == request.auth.uid`, `visibility == 'public'`, bounded string lengths, valid genre/mediaType/audioPreset enums, and server timestamp `request.time`.
4. `reels/{reelId}/likes/{userId}` may only be created or deleted by `request.auth.uid == userId`, requires the parent reel to exist, and must atomically adjust the parent reel's `likesCount` by exactly `+1` or `-1`.
5. `reels/{reelId}/comments/{commentId}` may only be created by the verified authenticated author (`authorId == request.auth.uid`), requires the parent reel to exist, and atomically increments `commentsCount` by `+1`. Only the comment author (or parent reel owner) may delete it.
6. `follows/{followId}` requires `followId == followerId + '_' + followingId`, `followerId == request.auth.uid`, and `followerId != followingId`. Creation/deletion atomically updates follower/following counts on existing user profiles.
7. All document IDs are validated with `^[a-zA-Z0-9_\-]+$` (usernames allow `^[a-z0-9_.]{3,24}$`).
8. All timestamps are strictly validated against `request.time`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Reel Create**: `{ authorId: "victim-uid", title: "Fake Track", ... }` created by `attacker-uid`.
2. **Shadow Field Injection on User Profile**: `{ uid: "attacker", username: "atk", isVerified: true, role: "admin", ... }`.
3. **PII Leak Attempt**: Signed-in user `other-uid` executes `get /userSecrets/victim-uid`.
4. **Unverified Email Write**: Token with `email_verified: false` attempts to create `/reels/reel_1`.
5. **Username Hijack**: `attacker-uid` attempts to overwrite or delete `/usernames/taken_name` owned by `victim-uid`.
6. **Value Poisoning on Reel Title**: `{ title: "<1500 char string>", ... }` or `{ title: 12345 }`.
7. **ID Poisoning**: Creating `/reels/` with a 1KB junk document ID or invalid characters.
8. **Fake Timestamp**: Creating a reel with client timestamp `2020-01-01T00:00:00Z` instead of `request.time`.
9. **Like Without Counter Sync**: Creating `/reels/r1/likes/u1` without incrementing `r1.likesCount` by `+1` in the same batch.
10. **Arbitrary Counter Inflation**: Updating `/reels/r1` directly to set `likesCount: 999999` without creating a matching like document.
11. **Self-Follow Abuse**: Creating `/follows/u1_u1` where `followerId == followingId`.
12. **Blanket Unscoped List Scrape**: Executing unscoped list on `/userSecrets` or `/users` containing email.
