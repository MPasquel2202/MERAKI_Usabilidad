import { Router } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { managerOnly, userFrom } from './auth.ts'
import { positiveId } from './http.ts'
import { invoicePdf, reportCsv, reportPdf } from './commercial-pdf.ts'
import { dashboard, history, historyFilters, report, reportFilters, saleDetail } from './commercial-queries.ts'
import {
  confirmationSchema, confirmSale, createCustomer, customerNameSchema, customerSchema, findCustomer, getInvoice,
  idempotencyKey, identificationSchema, recoverSale, searchCustomers,
} from './commercial-sales.ts'

export { commercialSchema } from './commercial-schema.ts'
export { seedCommercial } from './commercial-sales.ts'

export function commercialRouter(db: DatabaseSync) {
  const router = Router()

  router.get('/dashboard', (req, res) => {
    const user = userFrom(req)
    res.json(dashboard(db, user.id, user.role === 'manager'))
  })

  router.get('/customers', (req, res) => {
    if (req.query.identification === undefined && req.query.name !== undefined) {
      res.json({ customers: searchCustomers(db, customerNameSchema.parse(req.query.name)) })
      return
    }
    const identification = identificationSchema.parse(req.query.identification)
    res.json({ customer: findCustomer(db, identification) ?? null })
  })
  router.post('/customers', (req, res) => {
    res.status(201).json({ customer: createCustomer(db, customerSchema.parse(req.body)) })
  })

  router.post('/sales/confirm', (req, res) => {
    res.json(confirmSale(db, userFrom(req).id, confirmationSchema.parse(req.body)))
  })
  router.get('/sales/confirmation/:key', (req, res) => {
    res.json(recoverSale(db, userFrom(req).id, idempotencyKey.parse(req.params.key)))
  })
  router.get('/sales', managerOnly, (req, res) => {
    res.json(history(db, historyFilters.parse(req.query)))
  })
  router.get('/sales/:id', managerOnly, (req, res) => {
    const sale = saleDetail(db, positiveId(req.params.id))
    res.json({ sale, invoice: sale.invoiceId === null ? null : getInvoice(db, sale.invoiceId) })
  })

  router.get('/invoices/:id', (req, res) => {
    const user = userFrom(req)
    res.json({ invoice: getInvoice(db, positiveId(req.params.id), user.role === 'manager' ? undefined : user.id) })
  })
  router.get('/invoices/:id/pdf', async (req, res) => {
    const user = userFrom(req)
    const invoice = getInvoice(db, positiveId(req.params.id), user.role === 'manager' ? undefined : user.id)
    const pdf = await invoicePdf(invoice)
    res.attachment(`meraki-${invoice.number}.pdf`).send(pdf)
  })

  router.get('/reports', managerOnly, (req, res) => {
    res.json(report(db, reportFilters.parse(req.query)))
  })
  router.get('/reports/export', managerOnly, async (req, res) => {
    const filters = reportFilters.parse(req.query)
    const result = report(db, filters)
    const name = `meraki-ventas-${result.from}-${result.to}`
    if (filters.format === 'pdf') {
      const pdf = await reportPdf(result)
      res.attachment(`${name}.pdf`).send(pdf)
      return
    }
    res.attachment(`${name}.csv`).send(reportCsv(result))
  })
  return router
}
