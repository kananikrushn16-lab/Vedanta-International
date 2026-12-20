/**
 * Clears any temporary client-side storage, autosave, or recovery data created
 * during an unsaved Live Visual Editor session without touching auth tokens,
 * saved DB drafts, published versions, approvals, or change history.
 */
const TEMP_STORAGE_KEY_PATTERN =
  /(visual[_-]?editor|cms[_-]?(draft|unsaved|autosave|recovery)|editor[_-]?(draft|state|autosave|recovery|session)|preview[_-]?cache)/i;

const PROTECTED_KEY_PATTERN = /^(admin_token|auth_token|token|refresh_token)$/i;

function purgeWebStorage(storage: Storage | undefined, pageSlug?: string) {
  if (!storage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || PROTECTED_KEY_PATTERN.test(key)) continue;
      if (
        TEMP_STORAGE_KEY_PATTERN.test(key) ||
        (pageSlug && new RegExp(`(cms|editor|visual).*${pageSlug}`, 'i').test(key))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore storage access errors in restricted browser modes
  }
}

export async function clearVisualSessionStorage(pageSlug?: string): Promise<void> {
  if (typeof window === 'undefined') return;

  purgeWebStorage(window.localStorage, pageSlug);
  purgeWebStorage(window.sessionStorage, pageSlug);

  // Sweep any temporary IndexedDB stores used for editor recovery/autosave
  try {
    const idb = window.indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>;
    };
    if (idb && typeof idb.databases === 'function') {
      const dbs = await idb.databases();
      await Promise.all(
        dbs
          .filter((db) => db.name && TEMP_STORAGE_KEY_PATTERN.test(db.name))
          .map(
            (db) =>
              new Promise<void>((resolve) => {
                try {
                  const req = idb.deleteDatabase(db.name!);
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                } catch {
                  resolve();
                }
              })
          )
      );
    }
  } catch {
    // Ignore IndexedDB enumeration restrictions
  }

  // Sweep any temporary editor preview CacheStorage entries
  try {
    if ('caches' in window && typeof window.caches?.keys === 'function') {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => TEMP_STORAGE_KEY_PATTERN.test(name))
          .map((name) => window.caches.delete(name))
      );
    }
  } catch {
    // Ignore CacheStorage restrictions
  }
}
