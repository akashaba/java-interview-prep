## Introduction
Instagram is a photo and video sharing app: users post media, follow other users and scroll a feed of posts from people they follow. It combines three classic problems: storing and serving large media files, building a feed with fan-out, and handling users with millions of followers.

## Step 1: Requirements

### Functional
- Create a post with a photo or video and a caption.
- Follow and unfollow users.
- See a feed of recent posts from people you follow, newest first.
- (Often out of scope: likes, comments, stories, search, recommendations.)

### Non-functional
- Feed loads fast: under 500 ms.
- Media loads fast anywhere in the world.
- Eventual consistency is fine: a new post can take a minute to appear in followers' feeds.
- Scale: about 500 million daily users, 100 million posts a day, heavily read-heavy (around 100 reads per write).
- Uploads up to a few GB for videos; media is never lost.

---

## Step 2: Estimation
- 100 million posts a day, about 1,200 per second.
- Average photo about 2 MB after processing (several resolutions): about 200 TB of new media a day, so object storage plus a CDN is the only sensible option.
- 500 million users opening the feed about 10 times a day: about 60,000 feed reads per second, several times that at peak.

---

## Step 3: API
```
POST /posts/upload-url  { contentType, size }      -> { uploadUrl, mediaId }   (pre-signed URL)
POST /posts             { mediaId, caption }        -> post
POST /follows           { userId }                  -> 200
DELETE /follows/{userId}                            -> 200
GET  /feed?cursor=...&limit=20                      -> { posts, nextCursor }
```
The feed uses cursor pagination (the timestamp or id of the last post seen), not page numbers, because new posts arrive constantly.

---

## Step 4: Data model
- **User**: id, name, profile.
- **Post**: id, user_id, media keys, caption, created_at. Store in a wide-column store such as Cassandra or DynamoDB, keyed by user_id with created_at as the sort key, so "posts by user, newest first" is one query.
- **Follow**: follower_id, followee_id, with indexes both ways ("whom do I follow" and "who follows me").
- **Feed cache**: per user, a list of post ids in Redis.
- **Media**: in object storage (S3) under the media id, served through a CDN.

---

## Step 5: High-level design

### Posting
1. The client asks the post service for a **pre-signed upload URL** and uploads the file straight to S3. Large videos use **multipart upload** so a failed part can be retried.
2. An upload event triggers a **media processing** pipeline: resize photos into several sizes, transcode videos into adaptive streaming formats, strip metadata.
3. The client creates the post (caption plus media id); the post service writes it to the posts table and emits a "post created" event.
4. A **fan-out service** consumes the event and pushes the post id into each follower's feed cache.

### Reading the feed
1. The feed service reads the user's precomputed post id list from Redis.
2. It fetches post details (batched, cached) and returns media URLs pointing at the CDN.

---

## Step 6: Deep dives

### Fan-out on write versus on read
- **On write**: each new post is pushed to every follower's feed. Reads are cheap. Fine for normal users.
- **On read**: when a user opens the feed, query the posts of everyone they follow and merge. Cheap writes, slow reads.
- **Hybrid** (the standard answer): fan out on write for normal accounts; for celebrities (say over 100,000 followers) skip fan-out and merge their recent posts in at read time. The feed service needs the list of celebrities the user follows, which is small.

### Fast media everywhere
- Serve everything through a CDN; the client picks the resolution for its screen and network.
- Videos use adaptive bitrate streaming (HLS or DASH) so playback adapts to bandwidth.

### Keeping the feed cache small
- Store only post ids, capped at a few hundred per user. Users who have not opened the app for weeks have no cached feed; build it on demand (on read) when they return.

---

## Step 7: Trade-offs and wrap-up
- Precomputed feeds cost memory and write work but give fast reads, which matter most here.
- Eventual consistency in feeds is acceptable; strong consistency for the post itself.
- Extensions: ranking instead of pure time order, likes and comments counters, stories (24-hour expiry), explore and search.
