import { seedCatalog, type CatalogState } from './catalog.js'
import { seedCommercialState, type CommercialState } from './commercial.js'
import type { OfflineResult } from './protocol.js'
import { demoUsers } from './session.js'
import type { User } from '../../types.js'

type State = CatalogState & CommercialState & { users: User[] }
const recordId = 'meraki'
let database: Promise<IDBDatabase> | undefined

function openDatabase() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('meraki-demo-local', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('store')
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close()
          database = undefined
        }
        resolve(request.result)
      }
      request.onerror = () => reject(request.error)
    }).catch((error: unknown) => {
      database = undefined
      throw error
    })
  }
  return database
}

function seedState(): State {
  const catalog = seedCatalog()
  return { ...catalog, ...seedCommercialState(catalog.products, demoUsers), users: demoUsers }
}

export async function runOffline(write: boolean, operation: (state: State) => OfflineResult): Promise<OfflineResult> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('store', 'readwrite')
    const store = tx.objectStore('store')
    const get = store.get(recordId)
    let result: OfflineResult
    let failure: unknown
    get.onsuccess = () => {
      try {
        const saved = get.result as State | undefined
        const state = saved ?? seedState()
        result = operation(state)
        if ((!saved || write) && (!(result instanceof Response) || result.ok)) store.put(state, recordId)
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(failure ?? tx.error)
    tx.onerror = () => reject(tx.error)
  })
}
