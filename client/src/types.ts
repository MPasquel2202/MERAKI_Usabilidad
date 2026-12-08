export type Role = 'manager' | 'seller' | 'cashier'
export type User = { id: number; name: string; email: string; role: Role }
export const roleNames: Record<Role, string> = { manager: 'Gerente', seller: 'Vendedor', cashier: 'Cajero' }

export type HistoryRow = {
  id: number
  invoiceId: number | null
  number: string | null
  date: string
  customer: string
  seller: string
  method: string
  totalCents: number
  status: 'completed' | 'cancelled'
}
