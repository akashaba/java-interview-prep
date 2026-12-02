## Introduction
An LLM chat service (like ChatGPT) lets users hold conversations with a large language model. The model runs on expensive GPUs, each response takes seconds and is generated token by token, and demand is spiky. The design is about streaming responses, scheduling scarce GPU capacity, managing conversation history, and protecting the system from overload and abuse.

## Step 1: Requirements

### Functional
- Users start conversations and send messages; the model's reply streams back as it is generated.
- Users see and continue past conversations.
- (Often out of scope: file uploads, tools and browsing, image generation, fine-tuning.)

### Non-functional
- Time to first token under about 1 second; then a steady stream of tokens.
- High availability; graceful degradation under load (queue or shed requests rather than crash).
- Scale: about 100 million daily users, several messages each.
- Cost efficiency: GPUs are the dominant cost, so keep them busy.
- Rate limits per user and per plan.

---

## Step 2: Estimation
- 100 million users x 10 messages a day = 1 billion messages a day, about 12,000 per second average, several times that at peak.
- Each reply is a few hundred tokens and takes several seconds, so tens of thousands of generations are in flight at once. GPU capacity, not web servers, is the bottleneck.

---

## Step 3: API
```
POST /conversations                                 -> { conversationId }
POST /conversations/{id}/messages { content }       -> streamed reply (Server-Sent Events)
GET  /conversations?cursor=                         -> list
GET  /conversations/{id}/messages?cursor=           -> history
```
Streaming uses **Server-Sent Events** (one-way, over plain HTTP) or a WebSocket.

---

## Step 4: Data model
- **Conversation**: id, user_id, title, model, created_at, updated_at.
- **Message**: conversation_id, message_id (ordered), role (user or assistant), content, token count, created_at. A wide-column store (Cassandra, DynamoDB) keyed by conversation id fits the append-and-read-in-order pattern.
- **Usage**: user_id, period, tokens used, for rate limits and billing.

---

## Step 5: High-level design
1. The client sends a message to the **API gateway** (authentication, per-user rate limiting).
2. The **chat service** saves the user message, loads recent conversation history, builds the prompt (system prompt + history trimmed to the context window) and checks moderation.
3. It sends the request to the **inference router**, which picks a GPU cluster that serves the chosen model and has capacity.
4. **Model servers** run the model with **continuous batching**: many requests share each forward pass on the GPU, and new requests join the batch as others finish.
5. Tokens stream back through the router and chat service to the client over SSE. When generation finishes, the full reply is saved.

---

## Step 6: Deep dives

### Making GPUs efficient
- **Continuous batching** raises throughput many times compared with one request per GPU.
- **KV cache**: the attention keys and values for the prompt are kept in GPU memory during generation; memory, not compute, limits how many requests fit. Paged attention manages this memory in blocks.
- **Prefix caching**: reuse the KV cache for a shared system prompt or the earlier part of a conversation.

### Overload and fairness
- A **queue in front of the inference router** with priorities by plan; when the queue is too long, return a "busy, try again" response instead of timing out.
- Token-based rate limits per user (tokens per minute), not just request counts.
- Autoscale GPU pools on queue depth and time-to-first-token, knowing that GPUs take minutes to add.

### Long conversations
- The context window is limited: keep the most recent messages and summarise older ones, or retrieve relevant earlier parts.

### Reliability of streams
- If a stream breaks, the client can fetch the saved reply; the chat service saves partial output periodically.

### Safety
- Moderation checks on input and output; abuse detection on usage patterns.

---

## Step 7: Trade-offs and wrap-up
- Bigger batches mean higher throughput but slower individual responses; tune for the latency target.
- Serving several model sizes lets cheaper models handle simple requests (routing).
- Extensions: tools and retrieval (RAG), multi-region GPU capacity, conversation sharing, response caching for identical prompts.
