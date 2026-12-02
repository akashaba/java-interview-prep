## Introduction
An event ticketing service lets users find events, choose seats and buy tickets. Most of the time traffic is modest, but a popular on-sale (a stadium tour) brings millions of users at the same second for a few thousand seats. The core challenges are: never selling a seat twice, holding a seat while the user pays, and surviving the burst.

## Step 1: Requirements

### Functional
- View an event, with its venue and available seats.
- Search events by name, date, location, performer.
- Book tickets: pick seats, hold them during checkout, pay.

### Non-functional
- **Strong consistency for booking**: no double bookings, ever.
- High availability and low latency for browsing and search.
- Handle bursts: about 10 million users arriving for one popular event.
- Read-heavy: around 100 views per booking.

---

## Step 2: Estimation
- A 50,000-seat event with 10 million interested users: demand is 200 times supply, so most users will not get a ticket. The system must say so fairly and quickly rather than fall over.
- Seat map views at peak can reach hundreds of thousands per second, all for the same event.

---

## Step 3: API
```
GET  /events/{eventId}                        -> event, venue, performer, seat map with availability
GET  /events/search?q=&date=&location=        -> events
POST /bookings/reserve  { eventId, seatIds }  -> { bookingId, expiresAt }
POST /bookings/confirm  { bookingId, paymentDetails } -> booking
```

---

## Step 4: Data model
- **Event**: id, venue, performer, date, description.
- **Venue**: id, location, seat map.
- **Ticket**: id, event_id, seat, price, status (available, reserved, booked), reserved_until, booking_id.
- **Booking**: id, user_id, ticket ids, total, status (in_progress, confirmed, expired).

Tickets and bookings live in a relational database (Postgres) because booking needs transactions.

---

## Step 5: High-level design
1. **Event service** serves event details and seat maps; heavily cached (event data rarely changes).
2. **Search service** backed by Elasticsearch, fed from the database by change data capture.
3. **Booking service** handles reserve and confirm, talking to the database and to a payment provider (Stripe).
4. The client shows the seat map; seat availability is refreshed by polling or a server-sent events stream.

---

## Step 6: Deep dives

### Holding a seat during checkout
Options, from worst to best:
- **Long database lock** while the user pays: holds a transaction open for minutes. Do not do this.
- **Status plus expiry in the database**: set the ticket to *reserved* with reserved_until = now + 10 minutes in a transaction (`UPDATE ... WHERE status = 'available'`). A cron job or the read query treats expired reservations as available.
- **Distributed lock with TTL** (Redis SET NX with a 10-minute expiry) per seat. The lock expires on its own if the user abandons checkout; the database only records final bookings.

On confirm: charge the card (with an idempotency key), then mark the ticket *booked* in a transaction that checks it is still reserved for this booking.

### Surviving the on-sale burst
- A **virtual waiting room**: users join a queue (a Redis sorted set by arrival time) and are let in a few thousand at a time. They see their position, served through a WebSocket or polling.
- This protects the booking service and makes the outcome fair (first come, first served) rather than whoever retries fastest.
- Cache seat maps aggressively and push availability changes instead of recomputing them for every viewer.

### Search
- Elasticsearch with filters on date and location; cache popular queries; a CDN for static event pages.

---

## Step 7: Trade-offs and wrap-up
- Redis locks give automatic expiry but are a second source of truth; the database transaction on confirm is the final guard against double booking.
- The waiting room adds latency for users but keeps the system alive and fair.
- Extensions: seat recommendations ("best available"), bot protection (CAPTCHA, rate limits), resale marketplace.
