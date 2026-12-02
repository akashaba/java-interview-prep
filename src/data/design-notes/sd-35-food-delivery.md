## Introduction
A food delivery platform (like DoorDash or Uber Eats) connects three parties: customers who order, restaurants who prepare, and couriers who deliver. It combines a marketplace (search and ordering), an order workflow with several state changes, and a dispatch problem similar to ride sharing.

## Step 1: Requirements

### Functional
- Customers browse and search nearby restaurants and menus, then place an order and pay.
- Restaurants receive orders, accept them and mark them ready.
- The system assigns a courier, who picks up and delivers the order.
- Customers track order status and the courier's location live.

### Non-functional
- Search and menus load fast (under 500 ms); menus are read far more than changed.
- Orders and payments are never lost or duplicated (strong consistency for orders).
- Courier assignment in under a minute; tracking updates every few seconds.
- Scale: about 10 million orders a day, peaking at lunch and dinner.

---

## Step 2: Estimation
- 10 million orders a day is about 115 per second on average and several times that at dinner peak.
- Courier location updates (say 500,000 active couriers every 5 seconds) are about 100,000 writes per second, as in the ride-sharing design.

---

## Step 3: API
```
GET  /restaurants?lat=&long=&q=           -> nearby restaurants (open, delivering to you)
GET  /restaurants/{id}/menu               -> menu
POST /orders  { restaurantId, items, address, paymentMethod, idempotencyKey } -> order
GET  /orders/{orderId}                    -> status, courier, ETA
PATCH /orders/{orderId} (restaurant)      { status: accepted | ready }
PATCH /deliveries/{id}  (courier)         { status: picked_up | delivered }
POST /couriers/location { lat, long }
```

---

## Step 4: Data model
- **Restaurant**: id, location, hours, delivery radius, rating. **MenuItem**: restaurant_id, name, price, availability.
- **Order**: id, customer, restaurant, items, total, status (placed, accepted, preparing, ready, picked_up, delivered, cancelled), timestamps.
- **Delivery**: order_id, courier_id, status, ETA.
- **Courier location**: in a geospatial in-memory store.

Orders and payments in a relational database; restaurants and menus in a database plus a search index (Elasticsearch with geo queries) and a cache.

---

## Step 5: High-level design
1. **Search service** queries Elasticsearch for open restaurants within range of the customer's location, ranked by distance, rating and ETA.
2. **Menu service** serves menus from a cache, updated when restaurants change them.
3. **Order service** creates the order in a transaction, charges the payment through the payment service (with the idempotency key) and sends the order to the restaurant's tablet app.
4. An **order workflow** (a state machine, often run on a workflow engine like Temporal or a queue of events) drives each order through its states and times out stuck steps.
5. When the order is accepted, the **dispatch service** looks for couriers near the restaurant and assigns one, aiming for the courier to arrive when the food is ready.
6. **Tracking**: courier locations go to the location service; the customer app receives updates over a WebSocket or by polling.

---

## Step 6: Deep dives

### Dispatch
- Match on the courier's ETA to the restaurant versus the food-ready time, not only distance; batch two orders from the same restaurant for one courier when it saves time.
- Offer the order to one courier at a time with a short lock (as in ride sharing) so it is never assigned twice.

### Never losing or duplicating an order
- The client sends an idempotency key; the order service stores it with the order, so a retried request returns the same order.
- State changes are published as events (outbox pattern) so the restaurant app, dispatch and notifications all see the same sequence.

### Peak load at dinner
- Scale stateless services on queue depth; cache menus and search results per area; precompute restaurant ETAs.

---

## Step 7: Trade-offs and wrap-up
- A workflow engine makes long-running order flows reliable but adds infrastructure.
- Batching orders improves courier efficiency but can make individual deliveries slower.
- Extensions: ETA prediction with ML, surge pay for couriers, ratings, promotions, scheduled orders.
