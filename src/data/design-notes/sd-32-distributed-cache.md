## Introduction
A distributed cache (like Redis or Memcached) keeps hot data in memory across many machines so applications can read it in about a millisecond instead of hitting a database. Designing one means answering: how keys are spread over nodes, what happens when memory is full, how data expires, and what happens when a node dies.

## Step 1: Requirements

### Functional
- `set(key, value, ttl)`, `get(key)`, `delete(key)`.
- Values expire after their TTL.
- When memory is full, evict entries (least recently used).

### Non-functional
- Very low latency: under 10 ms, typically about 1 ms.
- High availability; losing some cached data is acceptable (it can be recomputed), but the cache must keep serving.
- Scale: about 1 TB of data and 100,000 requests per second, growing.
- Eventual consistency between replicas is acceptable.

---

## Step 2: Estimation
- 1 TB of data on machines with about 32 GB of usable memory each: around 32 nodes, more with replication and headroom (say 50).
- 100,000 requests per second over 50 nodes is 2,000 per node, far below what an in-memory node handles (tens of thousands), so memory size, not throughput, decides the node count.

---

## Step 3: API
```
GET    /cache/{key}                 -> value or 404
PUT    /cache/{key} { value, ttl }  -> 200
DELETE /cache/{key}                 -> 200
```
In practice clients use a binary protocol over TCP for speed, but the operations are the same.

---

## Step 4: A single node
- A **hash map** for O(1) lookup, plus a **doubly linked list** ordered by recent use: on every get, move the entry to the front; when memory is full, evict from the back (LRU). Both operations are O(1).
- **Expiry**: store an expiry time per entry. Check it lazily on read (expired means miss), and run a background sweep that samples keys and removes expired ones so memory is reclaimed.

---

## Step 5: High-level design
1. Clients use a **client library** that knows the cluster layout.
2. The library hashes each key to a node using **consistent hashing** (with virtual nodes for even spread), so adding or removing a node only moves a small share of keys.
3. Each node is a **primary with one or more replicas**. Writes go to the primary and are copied asynchronously to replicas.
4. A **configuration service** (ZooKeeper or etcd) holds the cluster membership; clients watch it for changes.

---

## Step 6: Deep dives

### Node failure
- Nodes send heartbeats. When a primary stops responding, a replica is promoted and the config service updates the map. Writes made just before the crash may be lost because replication is asynchronous; that is acceptable for a cache.

### Hot keys
- One very popular key (a celebrity profile) can overload one node. Options: replicate the hot key under several suffixed keys (`key#1..key#n`) and read a random one; or keep a small **local cache** in the application servers for the hottest keys.

### Cache stampede
- When a popular key expires, thousands of requests miss at once and hit the database. Fixes: a **lock** so only one request recomputes while others wait or get the stale value; **jittered TTLs** so keys do not expire together; **refresh ahead** before expiry.

### How applications use it
- **Cache-aside** (most common): read the cache; on a miss read the database and set the cache. Invalidate (delete) on writes.
- **Write-through**: write the cache and database together. **Write-behind**: write the cache now, database later (faster, riskier).

### Connection overhead
- Persistent connection pools and pipelining or batching (`MGET`) reduce round trips.

---

## Step 7: Trade-offs and wrap-up
- Asynchronous replication keeps latency low but can lose recent writes; synchronous replication would double write latency.
- Consistent hashing on the client avoids a proxy hop; a proxy layer (like twemproxy) simplifies clients at the cost of latency.
- Extensions: persistence snapshots, data types beyond strings (lists, sorted sets), multi-region replication.
