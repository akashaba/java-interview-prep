import "server-only";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

/*
 * Per-user key-value storage. Everything a person saves (progress, code, custom tests, videos)
 * is a row keyed by (user, kind, key).
 *  - DATABASE_URL set (hosted): Postgres, table created on first use.
 *  - otherwise (local):         data/user-data.json.
 */

export type Kind = "progress" | "code" | "tests" | "video" | "design";

interface Backend {
  get(user: string, kind: Kind, key: string): Promise<unknown>;
  all(user: string, kind: Kind): Promise<Record<string, unknown>>;
  set(user: string, kind: Kind, key: string, value: unknown): Promise<void>;
  del(user: string, kind: Kind, key: string): Promise<void>;
}

// ---------------------------------------------------------------- Postgres

function pgBackend(url: string): Backend {
  const sql = postgres(url, { max: 5, idle_timeout: 30, onnotice: () => {} });
  let ready: Promise<unknown> | null = null;
  const init = () =>
    (ready ??= sql`
      create table if not exists user_data (
        user_id    text not null,
        kind       text not null,
        key        text not null,
        value      jsonb not null,
        updated_at timestamptz not null default now(),
        primary key (user_id, kind, key)
      )`.catch((e) => { ready = null; throw e; }));
  return {
    async get(user, kind, key) {
      await init();
      const rows = await sql`select value from user_data where user_id = ${user} and kind = ${kind} and key = ${key}`;
      return rows[0]?.value;
    },
    async all(user, kind) {
      await init();
      const rows = await sql`select key, value from user_data where user_id = ${user} and kind = ${kind}`;
      return Object.fromEntries(rows.map((r) => [r.key as string, r.value]));
    },
    async set(user, kind, key, value) {
      await init();
      await sql`
        insert into user_data (user_id, kind, key, value) values (${user}, ${kind}, ${key}, ${sql.json(value as never)})
        on conflict (user_id, kind, key) do update set value = excluded.value, updated_at = now()`;
    },
    async del(user, kind, key) {
      await init();
      await sql`delete from user_data where user_id = ${user} and kind = ${kind} and key = ${key}`;
    },
  };
}

// ---------------------------------------------------------------- JSON file

const FILE = path.join(process.cwd(), "data", "user-data.json");
type FileData = { users: Record<string, Partial<Record<Kind, Record<string, unknown>>>> };

async function readFile(): Promise<FileData> {
  if (!existsSync(FILE)) return { users: {} };
  const raw = JSON.parse(await fs.readFile(FILE, "utf8"));
  if (raw.users) return raw as FileData;
  // Older layout (before accounts): { tests, videos } for the single local user.
  return { users: { local: { tests: raw.tests ?? {}, video: raw.videos ?? {} } } };
}

async function writeFile(d: FileData) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(d), "utf8");
  await fs.rename(tmp, FILE);
}

function fileBackend(): Backend {
  let queue: Promise<unknown> = Promise.resolve();
  // Serialize read-modify-write so concurrent requests do not clobber each other.
  const mutate = (fn: (d: FileData) => void) => {
    const next = queue.then(async () => {
      const d = await readFile();
      fn(d);
      await writeFile(d);
    });
    queue = next.catch(() => {});
    return next;
  };
  return {
    async get(user, kind, key) {
      return (await readFile()).users[user]?.[kind]?.[key];
    },
    async all(user, kind) {
      return { ...((await readFile()).users[user]?.[kind] ?? {}) };
    },
    set(user, kind, key, value) {
      return mutate((d) => { ((d.users[user] ??= {})[kind] ??= {})[key] = value; });
    },
    del(user, kind, key) {
      return mutate((d) => { delete d.users[user]?.[kind]?.[key]; });
    },
  };
}

const globalKv = globalThis as unknown as { __prepKv?: Backend };
export const kv: Backend = (globalKv.__prepKv ??= process.env.DATABASE_URL ? pgBackend(process.env.DATABASE_URL) : fileBackend());
