// The one `Cache` every view reads and writes, with explicit keys (SPEC, "Storage and caching"). Each entry is
// `{ fetchedAt, data }` as JSON. Entries are parsed once per run and kept in memory; writes go to both and
// notify the hooks that read the key, so a write in one view (a star in the repo menu) shows in every other
// view of the same run, and invalidating a key makes a mounted list refetch at once.

import { Cache } from "@raycast/api";

export interface Entry<T> {
  fetchedAt: number;
  data: T;
}

type Listener = () => void;

let cache: Cache | undefined;
const memory = new Map<string, Entry<unknown> | undefined>();
const listeners = new Map<string, Set<Listener>>();

function storage(): Cache {
  cache ??= new Cache();
  return cache;
}

function notify(key: string) {
  listeners.get(key)?.forEach((l) => l());
}

export function getEntry<T>(key: string): Entry<T> | undefined {
  if (!memory.has(key)) {
    let entry: Entry<unknown> | undefined;
    try {
      const raw = storage().get(key);
      entry = raw ? (JSON.parse(raw) as Entry<unknown>) : undefined;
    } catch {
      entry = undefined;
    }
    memory.set(key, entry);
  }
  return memory.get(key) as Entry<T> | undefined;
}

export function setEntry<T>(key: string, entry: Entry<T> | undefined): void {
  memory.set(key, entry as Entry<unknown> | undefined);
  try {
    if (entry === undefined) storage().remove(key);
    else storage().set(key, JSON.stringify(entry));
  } catch (e) {
    console.error(`Could not write cache entry ${key}`, e);
  }
  notify(key);
}

/** Replaces the data of an entry, keeping its `fetchedAt` (0 for a new entry, i.e. stale). */
export function updateData<T>(key: string, update: (data: T | undefined) => T | undefined): void {
  const entry = getEntry<T>(key);
  const data = update(entry?.data);
  if (data === entry?.data) return;
  setEntry(key, data === undefined ? undefined : { fetchedAt: entry?.fetchedAt ?? 0, data });
}

/** Marks an entry stale: its data stays on screen, and the next mount (or a mounted hook) refetches it. */
export function invalidate(key: string): void {
  const entry = getEntry(key);
  if (entry && entry.fetchedAt !== 0) setEntry(key, { ...entry, fetchedAt: 0 });
}

export function subscribe(key: string, listener: Listener): () => void {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Keys read or written in this run (whose entries are in memory). */
export function loadedKeys(): string[] {
  return [...memory.keys()].filter((k) => memory.get(k) !== undefined);
}

/** Empties the whole cache. */
export function clearAll(): void {
  storage().clear();
  const keys = [...memory.keys()];
  memory.clear();
  keys.forEach(notify);
}

/** Snapshot of the given in-memory entries, for rolling back an optimistic update. */
export function snapshot(keys: string[]): Map<string, Entry<unknown> | undefined> {
  return new Map(keys.map((k) => [k, getEntry(k)]));
}

export function restore(snap: Map<string, Entry<unknown> | undefined>): void {
  for (const [key, entry] of snap) if (memory.get(key) !== entry) setEntry(key, entry);
}
