import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'

// Keep the network editor usable when the browser blocks persistent storage.
export function openCache(key: string, document: Y.Doc) {
  try {
    if (typeof indexedDB === 'undefined') return null
    return new IndexeddbPersistence(key, document)
  } catch {
    return null
  }
}

// y-indexeddb 9 uses monotonically increasing auto-generated update keys.
// Reuse a local verifier and only read entries following the last committed key.
// A compacted state can overlap earlier entries. Yjs merges it idempotently.
export function cacheMonitor(
  persistence: IndexeddbPersistence,
  doc: Y.Doc,
  notify: (s: string) => void,
) {
  let timer = 0,
    closed = false,
    through = 0,
    revision = 0
  const saved = new Y.Doc()
  function changed() {
    if (closed) return
    const expected = ++revision
    notify('Writing locally')
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      const status = (s: string) => {
        if (!closed && expected === revision) notify(s)
      }
      try {
        const tx = persistence.db!.transaction('updates', 'readonly')
        const request = tx.objectStore('updates').openCursor(IDBKeyRange.lowerBound(through, true))
        request.onsuccess = () => {
          const cursor = request.result
          if (!cursor || closed) return
          try {
            Y.applyUpdate(saved, cursor.value)
            through = Number(cursor.key)
            cursor.continue()
          } catch {
            tx.abort()
          }
        }
        tx.oncomplete = () => {
          if (!closed && expected === revision)
            status(
              Y.equalSnapshots(Y.snapshot(saved), Y.snapshot(doc))
                ? 'Saved locally'
                : 'Local write pending',
            )
        }
        tx.onabort = () => status('Cache unavailable')
      } catch {
        status('Cache unavailable')
      }
    }, 500)
  }
  doc.on('update', changed)
  changed()
  return () => {
    closed = true
    clearTimeout(timer)
    doc.off('update', changed)
    saved.destroy()
  }
}
