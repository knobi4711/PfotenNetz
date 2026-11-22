import * as SecureStore from 'expo-secure-store';

/**
 * A small per-account preference store on top of expo-secure-store (native)
 * and localStorage (web).
 *
 * Values are JSON serialized, cached in memory so screens render the stored
 * value on the very first frame, and writes are serialized per account so a
 * rapid sequence of changes cannot be persisted out of order.
 */
export interface PreferenceStore<T> {
  /** Storage key of an account, exposed for tests and debugging. */
  storageKey: (userId: string) => string;
  /** The value known for this account, without waiting for storage. */
  cached: (userId: string | null | undefined) => T;
  /** Reads the stored value of an account, falling back to the default. */
  read: (userId: string) => Promise<T>;
  /** Stores a value and keeps the cache up to date. */
  save: (userId: string, value: T) => Promise<void>;
}

function hasUser(userId: string | null | undefined): userId is string {
  return typeof userId === 'string' && userId.length > 0;
}

function webStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

async function readValue(key: string): Promise<string | null> {
  const storage = webStorage();
  if (storage !== null) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeValue(key: string, value: string): Promise<void> {
  const storage = webStorage();
  if (storage !== null) {
    try {
      storage.setItem(key, value);
    } catch {
      // Storage can be blocked (private mode); the in-memory cache still applies.
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // The in-memory cache keeps the value until the app restarts.
  }
}

/**
 * Creates a preference store for one key prefix.
 *
 * `normalize` repairs whatever was stored (unknown ids, duplicates, data from
 * older app versions) and doubles as the copy function, so callers never share
 * mutable state with the cache. It must return the default value when called
 * with `undefined`.
 */
export function createPreferenceStore<T>(options: {
  keyPrefix: string;
  normalize: (value: unknown) => T;
}): PreferenceStore<T> {
  const { keyPrefix, normalize } = options;
  const cache = new Map<string, T>();
  const loading = new Map<string, Promise<T>>();
  const writes = new Map<string, Promise<void>>();

  const storageKey = (userId: string) => `${keyPrefix}.${userId}`;
  const defaultValue = () => normalize(undefined);

  function parse(raw: string | null): T {
    if (raw === null) return defaultValue();
    try {
      return normalize(JSON.parse(raw));
    } catch {
      return defaultValue();
    }
  }

  function cached(userId: string | null | undefined): T {
    if (!hasUser(userId)) return defaultValue();
    const value = cache.get(userId);
    return value === undefined ? defaultValue() : normalize(value);
  }

  function read(userId: string): Promise<T> {
    const value = cache.get(userId);
    if (value !== undefined) return Promise.resolve(normalize(value));
    const inFlight = loading.get(userId);
    if (inFlight !== undefined) return inFlight;

    const promise = (async (): Promise<T> => {
      const value = parse(await readValue(storageKey(userId)));
      cache.set(userId, value);
      loading.delete(userId);
      return normalize(value);
    })();
    loading.set(userId, promise);
    return promise;
  }

  function save(userId: string, value: T): Promise<void> {
    const next = normalize(value);
    cache.set(userId, next);
    const previous = writes.get(userId) ?? Promise.resolve();
    const write = previous
      .catch(() => undefined)
      .then(() => writeValue(storageKey(userId), JSON.stringify(next)));
    writes.set(userId, write);
    return write;
  }

  return { storageKey, cached, read, save };
}
