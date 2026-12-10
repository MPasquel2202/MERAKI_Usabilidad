import {createContext, useContext, useRef, useState, type Dispatch, type ReactNode, type SetStateAction} from 'react'
import {addCartProduct, readPendingSale, type CartLine, type Customer, type Product} from './model.js'

type Draft = {
  lines: CartLine[]
  customer: Customer | null
  pending: string | null
}

type DraftContext = Draft & {
  locked: boolean
  add: (product: Product, quantity: number) => string | null
  setLines: Dispatch<SetStateAction<CartLine[]>>
  setCustomer: Dispatch<SetStateAction<Customer | null>>
  setPending: Dispatch<SetStateAction<string | null>>
}

const MobileSaleDraft = createContext<DraftContext | null>(null)

function SaleDraft({userId, children}: {userId: number; children: ReactNode}) {
  const [draft, setDraft] = useState<Draft>(() => ({lines: [], customer: null, pending: readPendingSale(userId)}))
  const current = useRef(draft)

  function update<K extends keyof Draft>(field: K, next: SetStateAction<Draft[K]>) {
    const value = typeof next === 'function' ? (next as (previous: Draft[K]) => Draft[K])(current.current[field]) : next
    current.current = {...current.current, [field]: value}
    setDraft(current.current)
  }

  function add(product: Product, quantity: number) {
    if (current.current.pending) return 'Comprueba la venta pendiente antes de modificar el carrito.'
    const result = addCartProduct(current.current.lines, product, quantity)
    if (result.error) return result.error
    update('lines', result.lines)
    return null
  }

  return <MobileSaleDraft.Provider value={{
    ...draft,
    locked: draft.pending !== null,
    add,
    setLines: next => update('lines', next),
    setCustomer: next => update('customer', next),
    setPending: next => update('pending', next),
  }}>{children}</MobileSaleDraft.Provider>
}

export function MobileSaleDraftProvider({userId, children}: {userId: number; children: ReactNode}) {
  return <SaleDraft userId={userId} key={userId}>{children}</SaleDraft>
}

export function useMobileSaleDraft() {
  return useContext(MobileSaleDraft)
}
