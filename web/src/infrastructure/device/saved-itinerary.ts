import { z } from 'zod'

/** A trip copy kept in IndexedDB so it opens with no connection. One per device. */
const schema = z.object({
  tripId: z.string(),
  name: z.string(),
  timeZone: z.string(),
  savedAt: z.number(),
  stops: z.array(z.object({ id: z.string(), name: z.string(), activity: z.string(), scheduledAt: z.number(), visited: z.boolean() })),
  packing: z.array(z.object({ id: z.string(), name: z.string(), packed: z.boolean() })),
})
export type SavedItinerary = z.infer<typeof schema>

const STORE = 'itinerary'
const KEY = 'current'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tararelay', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, operate: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = operate(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export const saveItinerary = async (itinerary: SavedItinerary): Promise<void> => void (await withStore('readwrite', (s) => s.put(itinerary, KEY)))
export const loadItinerary = async (): Promise<SavedItinerary | null> => schema.safeParse(await withStore<unknown>('readonly', (s) => s.get(KEY))).data ?? null
export const clearItinerary = async (): Promise<void> => void (await withStore('readwrite', (s) => s.delete(KEY)))
