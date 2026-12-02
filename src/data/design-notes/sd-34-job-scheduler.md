## Introduction
A distributed job scheduler runs tasks at a given time or on a schedule (like cron, but for a whole company): send a report every morning, retry a failed payment in an hour, run a nightly batch. It must run each job on time, run it once (or at least once, safely), and survive machines dying.

## Step 1: Requirements

### Functional
- Schedule a job to run once at a given time, or repeatedly with a cron expression.
- Run the job's task (call a service, run a container or script) with parameters.
- See the status and history of runs; retry failures with a policy.

### Non-functional
- Jobs start within about 2 seconds of their scheduled time.
- **At-least-once** execution, with jobs written to be idempotent; no job silently skipped.
- Highly available and durable: a scheduled job is never lost.
- Scale: about 10,000 job runs per second at peak, millions of scheduled jobs.

---

## Step 2: Estimation
- 10,000 runs per second at peak means the scheduler must find due jobs very quickly; scanning a whole table every second is not an option.
- Execution history grows fast (hundreds of millions of rows a month); keep it in a write-friendly store with a retention policy.

---

## Step 3: API
```
POST   /jobs  { name, task, params, schedule: { at | cron }, retryPolicy }  -> job
GET    /jobs/{jobId}                                                       -> job + next run
GET    /jobs/{jobId}/executions?status=                                    -> runs
DELETE /jobs/{jobId}
```

---

## Step 4: Data model
- **Job** (definition): job_id, owner, task, params, cron or run_at, retry policy.
- **Execution** (each run): execution_id, job_id, scheduled_time, status (pending, running, succeeded, failed, retrying), attempt, worker, started_at, finished_at.

Key the executions table so the scheduler can ask "which executions are due in the next few minutes?" efficiently: for example a partition per time bucket (minute) with scheduled_time as the sort key (DynamoDB or Cassandra), or an index on (status, scheduled_time) in Postgres.

For cron jobs, create the **next** execution row when the current one is scheduled or finishes, rather than all future runs.

---

## Step 5: High-level design
1. **Job API service** stores job definitions and creates the first execution row.
2. A **scheduler / watcher** runs every few minutes, queries executions due in the next window (say 5 minutes) and puts them on a **delay queue** with their exact time (SQS with delay, a Redis sorted set by timestamp, or Kafka plus a timer service).
3. When an execution becomes due, **workers** pull it, mark it *running*, execute the task and record the result.
4. Failures are retried with exponential backoff by scheduling a new attempt; after the last attempt the execution is marked *failed* and an alert is sent.

---

## Step 6: Deep dives

### Precise timing without scanning
- The two-step approach (periodic query for the next window, then a precise delay queue) gives second-level accuracy while the database is only queried every few minutes.
- Jobs created for the very near future skip the database poll and go straight to the queue.

### Not running a job twice (or losing it)
- Workers **claim** an execution with a conditional update (`status = pending -> running`, with a lease expiry). If a worker crashes, the lease expires and another worker takes it: at-least-once.
- Workers send heartbeats to extend the lease for long jobs.
- Since a job may run twice in rare cases, tasks should be **idempotent** (pass the execution id as an idempotency key).

### Scaling
- Partition the executions by time bucket and spread watcher work across instances by partition.
- Workers scale horizontally on queue depth; separate queues per priority or per tenant prevent one noisy owner from starving others.

### Observability
- Dashboards for due versus started lag, failure rates and queue depth; alerts when lag passes a threshold.

---

## Step 7: Trade-offs and wrap-up
- Exactly-once is very hard; at-least-once plus idempotent tasks is the practical choice.
- A sorted set in Redis is simple and fast but needs replication; a managed delay queue is easier to operate.
- Extensions: job dependencies (DAGs, as in Airflow), per-tenant quotas, pausing and backfilling schedules.
