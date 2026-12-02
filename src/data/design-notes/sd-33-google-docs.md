## Introduction
A collaborative document editor lets several people edit the same document at the same time and see each other's changes and cursors live. The central problem is **concurrent edits**: two people typing at the same position at the same moment must end up with the same document, without either losing their work.

## Step 1: Requirements

### Functional
- Create documents and edit them.
- Several users edit the same document concurrently and see changes in real time.
- See other users' cursors and presence.
- (Often out of scope: comments, permissions UI, offline editing, version history browsing.)

### Non-functional
- All users converge to the same document (**eventual consistency with convergence**).
- Low latency for edits: changes appear for others within about 100 ms.
- Durable: an acknowledged edit is never lost.
- Scale: millions of documents; up to about 100 concurrent editors per document.

---

## Step 2: Estimation
- Edits are small (a few characters) but frequent: a fast typist produces several operations per second.
- Storage is dominated by the operation history, not the text itself; compact it into snapshots periodically.

---

## Step 3: API
```
POST /docs                         -> { docId }
GET  /docs/{docId}                 -> latest snapshot + version
WS   /docs/{docId}/connect         -> bidirectional stream of operations and presence
```
Operations over the WebSocket: `insert(position, text, baseVersion)`, `delete(position, length, baseVersion)`, plus cursor updates.

---

## Step 4: Data model
- **Document metadata**: id, title, owner, permissions (relational database).
- **Operations log**: doc_id, version, operation, user, timestamp. Append-only (Cassandra or a similar write-friendly store).
- **Snapshots**: doc_id, version, full content, written every N operations so loading a document does not replay its whole history.

---

## Step 5: High-level design
1. Opening a document loads the latest snapshot plus later operations from the **document service**.
2. The client connects by WebSocket to a **collaboration server**. All editors of one document must reach the **same server** (route by doc id with consistent hashing), so that one place orders the operations.
3. A client applies its own edit immediately (so typing feels instant) and sends the operation with the version it was based on.
4. The server transforms the operation against any operations it has already accepted since that version, assigns the next version, appends it to the log and broadcasts it to the other editors.
5. Cursor positions travel on the same connection but are not stored.

---

## Step 6: Deep dives

### Operational transformation (OT)
- Example: the text is "abc". Alice inserts "X" at position 0; Bob deletes the character at position 2 ("c"). If Bob's delete is applied after Alice's insert without change, it would delete "b". OT **transforms** Bob's operation: since an insert happened before position 2, shift it to position 3.
- The server is the single authority that orders operations, which keeps OT manageable. Google Docs uses this approach.

### CRDTs (the alternative)
- Conflict-free replicated data types give every character a unique, ordered id, so concurrent operations commute and no central transformation is needed. They suit peer-to-peer and offline editing, but use more memory.

### Scaling collaboration servers
- Shard documents across servers by doc id. A coordination service (ZooKeeper) maps doc to server; if a server fails, another takes over, reloads the snapshot plus log, and clients reconnect.

### Durability and loading speed
- Write each operation to the log before acknowledging it. Compact the log into snapshots periodically and in the background.

---

## Step 7: Trade-offs and wrap-up
- OT with a central server per document is simpler and proven; CRDTs remove the central server but cost memory and complexity.
- One server per document caps concurrent editors per document, which is acceptable (around 100).
- Extensions: offline mode (queue operations, rebase on reconnect), version history from snapshots, comments, permissions.
