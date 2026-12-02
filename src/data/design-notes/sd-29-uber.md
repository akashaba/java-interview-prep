## Introduction
A ride-sharing service matches riders who request a trip with nearby available drivers, tracks the trip in real time and charges at the end. The hard parts are the constant stream of driver location updates and matching a rider to exactly one driver, quickly, without two riders getting the same driver.

## Step 1: Requirements

### Functional
- Riders enter a pickup and destination and get a fare estimate.
- Riders request a ride and are matched with a nearby available driver.
- Drivers accept or decline requests and update their location while online.
- Both sides see each other's location during the trip.

### Non-functional
- Matching in under a minute, ideally a few seconds.
- **Strong consistency for matching**: a driver gets at most one ride request at a time, and a ride gets one driver.
- High availability for location updates and requests, especially at peak (Friday night, concert end).
- Scale: on the order of 10 million riders a day and a few million drivers.

---

## Step 2: Estimation
- 2 million drivers online at peak, each sending a location every 5 seconds: **400,000 location writes per second**.
- A location update is tiny (driver id, lat, long, timestamp: under 100 bytes), so the volume is in the write rate, not in storage.
- 10 million rides a day is about 115 ride requests per second on average, a few thousand at peak.

The location write rate is what shapes the design: a normal relational database would struggle with 400K updates per second.

---

## Step 3: API
```
POST /fare            { pickup, destination }          -> { fareId, price, eta }
POST /rides           { fareId }                       -> { rideId, status: "matching" }
POST /drivers/location { lat, long }   (every 5 s)     -> 200
PATCH /rides/{rideId} { action: "accept" | "decline" } -> ride
GET  /rides/{rideId}                                    -> ride with driver, status, locations
```
The user and driver ids come from the auth token, never from the request body.

---

## Step 4: Data model
- **Rider**, **Driver** (vehicle, status: offline, available, on_trip).
- **Fare**: id, rider, pickup, destination, price, eta, expires_at.
- **Ride**: id, rider, driver, fare, status (matching, accepted, in_progress, completed, cancelled), timestamps.
- **Driver location**: driver id, lat, long, updated_at. This lives in a geospatial in-memory store, not the main database.

The main database (Postgres, or DynamoDB at large scale) holds riders, drivers, fares and rides.

---

## Step 5: High-level design
1. The rider app calls the **ride service** for a fare estimate (it calls a third-party mapping service for distance and time).
2. The rider confirms; the ride service creates a ride with status *matching* and hands it to the **matching service**.
3. Drivers' apps send locations to a **location service**, which writes them to a **geospatial index** (Redis with GEOADD/GEOSEARCH, or a geohash/quadtree index).
4. The matching service queries the index for available drivers near the pickup, ranks them (distance, ETA, rating) and sends a request to the best one through the **notification service** (push notification, or the driver app's WebSocket).
5. If the driver accepts within the timeout (for example 10 seconds), the ride is assigned; otherwise the next driver is tried.
6. During the trip both apps stream locations through the location service.

---

## Step 6: Deep dives

### Handling 400K location updates a second
- Keep current locations in memory: Redis geospatial sets give O(log n) inserts and radius searches. Shard by region (city or geohash prefix).
- Locations are ephemeral: if a few are lost, the next update arrives in seconds. Use TTLs so drivers who go offline drop out.
- **Adaptive update frequency**: the app sends less often when the driver is parked or nobody is near, and more often during a trip.

### Never offering one driver to two riders
- Before sending a request, take a **distributed lock** on the driver with a TTL equal to the accept timeout (Redis SET NX with expiry). Other matchers skip locked drivers.
- If the driver declines or the lock expires, the driver becomes available again automatically.
- The ride row is updated with a conditional write (status = matching) so a ride is assigned only once.

### Not losing ride requests at peak
- Put ride requests on a **queue** (Kafka or SQS) partitioned by region; matching workers consume them. A crashed worker's requests are picked up by another.

### Surge and hot spots
- Busy areas (stadiums) get many requests at once; shard by finer geohash there and scale matchers per region.
- Surge pricing is computed from supply and demand per area and attached to the fare.

---

## Step 7: Trade-offs and wrap-up
- Redis is fast but in memory; replicas protect against node loss, and losing a few seconds of locations is acceptable.
- Locks with TTLs are simpler than a central dispatcher, but need careful timeouts.
- Extensions: ride pooling, scheduled rides, driver ETA predictions with ML, fraud detection, payments (see the payment system chapter).
