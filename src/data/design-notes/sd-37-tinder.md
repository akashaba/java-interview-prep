## Introduction
A dating app like Tinder shows each user a stack of nearby profiles that match their preferences. Users swipe right (like) or left (pass); when two users like each other, it is a match and both are notified. The challenges are building the profile stack quickly from location and preferences, recording a huge number of swipes, and detecting matches reliably.

## Step 1: Requirements

### Functional
- Users set a profile and preferences (age range, distance, gender).
- Users see a stack of potential matches near them.
- Users swipe right or left on each profile.
- When both users swipe right on each other, both are notified of the match.

### Non-functional
- Matches are detected **consistently**: if both swiped right, the match must be found exactly once, even if they swiped at the same moment.
- The stack loads fast (under 300 ms).
- Users do not see profiles they have already swiped on.
- Scale: about 20 million daily users, about 100 swipes each: 2 billion swipes a day.

---

## Step 2: Estimation
- 2 billion swipes a day is about 25,000 writes per second on average, more at evening peaks.
- Each swipe is small (two user ids, a direction, a timestamp: about 50 bytes): about 100 GB a day, so a write-optimised store is needed.

---

## Step 3: API
```
PUT  /profile                         { ...profile, preferences }
GET  /feed?lat=&long=                 -> list of profiles (the stack)
POST /swipes  { targetUserId, decision: "yes" | "no" }  -> { match: boolean }
GET  /matches                         -> matches
```

---

## Step 4: Data model
- **Profile**: user_id, age, gender, location (lat, long, geohash), preferences, photos (in object storage plus CDN).
- **Swipe**: swiper_id, swipee_id, decision, timestamp. Stored in Cassandra or DynamoDB, partitioned by swiper_id.
- **Match**: user_a, user_b, created_at.

---

## Step 5: High-level design
1. **Profile service** stores profiles; location updates go to a **geospatial search index** (Elasticsearch with geo filters, or geohash-sharded tables).
2. **Feed service** builds the stack: query the index for users within distance who match the age and gender preferences (both ways), remove users already swiped on, rank, and return a batch. Precompute stacks for active users and cache them.
3. **Swipe service** records swipes and checks for matches.
4. **Notification service** sends push notifications for new matches.

---

## Step 6: Deep dives

### Detecting a match exactly once
- Naive approach: on a right swipe, write it, then read whether the other user already swiped right. If both users swipe at the same moment, each might miss the other's write.
- Fix: put both users' swipes about each other in the **same partition** by using a key built from the sorted pair (`min(a,b):max(a,b)`), and do the write-and-check atomically (a Redis Lua script, or a conditional write in DynamoDB). Whoever completes second sees the first swipe and creates the match.

### Not showing already-swiped profiles
- Keep a per-user set of swiped user ids for recent history, or a **Bloom filter** per user to keep memory small (an occasional false positive just hides one profile). Filter the stack against it.

### Fast stacks
- Precompute the next stack in the background when the user is near the end of the current one; cache it.
- Index by geohash so a location query touches a few cells; refresh a user's location only when it changes meaningfully.

### Hot users
- Very popular profiles receive many right swipes; the per-pair key spreads that load across partitions.

---

## Step 7: Trade-offs and wrap-up
- Bloom filters save memory at the cost of rarely hiding a profile.
- Precomputed stacks go stale (people move, preferences change); keep them short-lived.
- Extensions: ranking with ML (who is likely to match), chat between matches (see the chat system chapter), super likes, safety and moderation.
