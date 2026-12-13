import { Check, Minus, Plus, ShoppingCart } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../../lib/format.js'
import { useMobileSaleDraft } from '../sales/mobile-cart.js'
import { maxUnitsPerLine } from '../sales/model.js'
import { ProductImage } from './components.js'
import type { Product } from './model.js'

export function remainingToAdd(product: Product, cartQuantity: number) {
  return Math.max(0, Math.min(product.stock, maxUnitsPerLine) - cartQuantity)
}

export function AndroidQuantity({ product, onClose, onAdd }: {
  product: Product
  onClose: () => void
  onAdd: (quantity: number) => void
}) {
  const draft = useMobileSaleDraft()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [quantity, setQuantity] = useState(1)
  const [error, setError] = useState('')
  const placed = draft?.lines.find(line => line.product.id === product.id)?.quantity ?? 0
  const maximum = remainingToAdd(product, placed)
  const chosen = Math.min(quantity, maximum)

  useEffect(() => {
    const sheet = dialog.current
    if (sheet && !sheet.open) sheet.showModal()
  }, [])

  function confirm() {
    if (!draft || draft.locked || chosen < 1) return
    const failure = draft.add(product, chosen)
    if (failure) {
      setError(failure)
      return
    }
    onAdd(chosen)
    dialog.current?.close()
  }

  return <dialog className="android-quantity-sheet" ref={dialog} onClose={onClose} aria-labelledby={title} onClick={event => {
    if (event.target !== event.currentTarget) return
    const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) event.currentTarget.close()
  }}>
    <div className="android-quantity-content">
      <div className="android-quantity-handle" aria-hidden="true" />
      <header className="android-quantity-heading">
        <h2 id={title}>Agregar producto</h2>
        <span className="catalog-badge is-available">{maximum} disp.</span>
      </header>
      <div className="android-quantity-product">
        <ProductImage product={product} />
        <span><strong>{product.name}</strong><small>Código: {product.code}</small></span>
        <strong className="android-product-amount">{money(product.priceCents)}</strong>
      </div>
      <p className="android-quantity-label">Seleccione la cantidad</p>
      <div className="android-quantity-stepper">
        <button type="button" className="btn catalog-button" onClick={() => { setQuantity(chosen - 1); setError('') }} disabled={chosen <= 1} aria-label="Reducir cantidad"><Minus size={21} /></button>
        <output aria-label="Cantidad">{chosen}</output>
        <button type="button" className="btn catalog-button" onClick={() => { setQuantity(chosen + 1); setError('') }} disabled={chosen >= maximum} aria-label="Aumentar cantidad"><Plus size={21} /></button>
      </div>
      {placed > 0 && <p className="catalog-muted android-quantity-label">Ya tienes {placed} en el carrito.</p>}
      <div className="android-quantity-subtotal"><span>Subtotal ({chosen} u.)</span><strong>{money(chosen * product.priceCents)}</strong></div>
      {error && <p className="catalog-error" role="alert">{error}</p>}
      <div className="android-product-actions">
        <button type="button" className="btn catalog-button" onClick={() => dialog.current?.close()}>Cancelar</button>
        <button type="button" className="btn catalog-button primary" onClick={confirm} disabled={!draft || draft.locked || chosen < 1}><Check size={18} aria-hidden="true" /> Confirmar</button>
      </div>
    </div>
  </dialog>
}

export function AndroidCartNotice({ message }: { message: string }) {
  return <div className="android-cart-notice">
    <p role="status"><Check size={17} aria-hidden="true" /> {message}</p>
    <Link className="btn catalog-button tinted" to="/ventas/nueva"><ShoppingCart size={17} aria-hidden="true" /> Ver carrito</Link>
  </div>
}
