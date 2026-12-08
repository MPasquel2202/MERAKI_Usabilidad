import PDFDocument from 'pdfkit'
import { commercialTimeZone } from './commercial-time.ts'
import type { Report } from './commercial-queries.ts'
import type { Invoice, PaymentMethod } from './commercial-sales.ts'

const violet = '#5B2C83'
const text = '#241C2C'
const rule = '#E5DCEC'
const demoLegend = 'COMPROBANTE DE DEMOSTRACIÓN — SIN VALIDEZ TRIBUTARIA'
const paymentLabels: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
}
const dateTime = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: commercialTimeZone,
})
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

function currency(cents: number) {
  return money.format(cents / 100)
}

function renderPdf(title: string, content: (document: PDFKit.PDFDocument) => void) {
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({ size: 'A4', margin: 48, info: { Title: title, Author: 'MERAKI Comercial' } })
    const chunks: Buffer[] = []
    document.on('data', chunk => chunks.push(chunk))
    document.on('end', () => resolve(Buffer.concat(chunks)))
    document.on('error', reject)
    try {
      content(document)
      document.end()
    } catch (error) {
      document.destroy()
      reject(error)
    }
  })
}

function heading(doc: PDFKit.PDFDocument, title: string, brand = 'MERAKI Comercial') {
  doc.font('Helvetica-Bold').fontSize(23).fillColor(violet).text(brand)
  doc.moveDown(0.35).fontSize(16).fillColor(text).text(title)
  doc.moveDown(0.45).font('Helvetica').fontSize(10)
}

export function invoicePdf(invoice: Invoice) {
  return renderPdf(`Factura de demostración ${invoice.number}`, doc => {
    heading(doc, `Comprobante ${invoice.number}`, invoice.issuer.name)
    doc.font('Helvetica-Bold').fillColor('#9F1635').text(demoLegend)
    doc.moveDown(0.65).font('Helvetica').fillColor(text)
    doc.text(`${invoice.issuer.city} · ${dateTime.format(new Date(invoice.date))}`)
    doc.text(`Estado fiscal  ${invoice.status}`)
    doc.moveDown().font('Helvetica-Bold').text('Cliente').font('Helvetica')
    const customer = invoice.customer
    doc.text(`${customer.firstName} ${customer.lastName}`)
    doc.text(`Cédula  ${customer.identification}`)
    if (customer.address) doc.text(customer.address)
    doc.moveDown()

    const nameX = 48
    const quantityX = 310
    const unitX = 363
    const amountX = 447
    const width = doc.page.width - 96
    const bottom = doc.page.height - 48

    function lineHeader() {
      const y = doc.y
      doc.rect(nameX, y, width, 23).fill('#F2EAF8')
      doc.fillColor(violet).font('Helvetica-Bold').fontSize(9)
      doc.text('Producto', nameX + 5, y + 7, { width: 220 })
      doc.text('Cant.', quantityX, y + 7, { width: 40, align: 'right' })
      doc.text('Precio unitario', unitX, y + 7, { width: 75, align: 'right' })
      doc.text('Importe', amountX, y + 7, { width: 95, align: 'right' })
      doc.x = nameX
      doc.y = y + 26
      doc.font('Helvetica').fillColor(text)
    }

    function continuedPage(showHeader: boolean) {
      doc.addPage()
      heading(doc, `Comprobante ${invoice.number}`, invoice.issuer.name)
      doc.fillColor(violet).text(demoLegend)
      doc.fillColor(text).moveDown()
      if (showHeader) lineHeader()
    }

    lineHeader()
    for (const line of invoice.lines) {
      const label = `${line.name} · ${line.code}`
      const height = Math.max(24, doc.heightOfString(label, { width: 250 }) + 12)
      if (doc.y + height > bottom) continuedPage(true)
      const y = doc.y
      doc.text(label, nameX + 5, y + 4, { width: 250 })
      doc.text(String(line.quantity), quantityX, y + 4, { width: 40, align: 'right' })
      doc.text(currency(line.unitPriceCents), unitX, y + 4, { width: 75, align: 'right' })
      doc.text(currency(line.lineSubtotalCents), amountX, y + 4, { width: 95, align: 'right' })
      doc.moveTo(nameX, y + height).lineTo(nameX + width, y + height).strokeColor(rule).stroke()
      doc.x = nameX
      doc.y = y + height + 2
    }

    if (doc.y + 128 > bottom) continuedPage(false)
    doc.moveDown().fontSize(10)
    doc.text(`Subtotal  ${currency(invoice.subtotalCents)}`, { align: 'right' })
    doc.text(`IVA (${invoice.taxRateBps / 100} %)  ${currency(invoice.taxCents)}`, { align: 'right' })
    doc.moveDown(0.3).font('Helvetica-Bold').fillColor(violet).fontSize(14)
    doc.text(`Total  ${currency(invoice.totalCents)}`, { align: 'right' })
    doc.moveDown(0.65).font('Helvetica').fontSize(10).fillColor(text)
    doc.text(`Pago simulado  ${paymentLabels[invoice.method]}`)
    if (invoice.receivedCents !== null && invoice.changeCents !== null) {
      doc.text(`Recibido  ${currency(invoice.receivedCents)} · Cambio  ${currency(invoice.changeCents)}`)
    }
  })
}

function reportMetrics(report: Report) {
  return [
    ['Total de ventas completadas', currency(report.salesCents)],
    ['Transacciones', String(report.transactions)],
    ['Unidades vendidas', String(report.units)],
    ['Productos disponibles', String(report.availableProducts)],
    ['Productos con existencias bajas', String(report.lowStock)],
    ['Productos agotados', String(report.outOfStock)],
  ]
}

export function reportPdf(report: Report) {
  return renderPdf('Reporte de ventas', doc => {
    heading(doc, 'Reporte de ventas')
    doc.text(`${report.from} a ${report.to} · Hora de Ecuador`)
    doc.moveDown()
    for (const [name, value] of reportMetrics(report)) doc.text(`${name}   ${value}`)
    const sections = [
      { name: 'Ventas por periodo', rows: report.series.map(row => `${row.label}   ${currency(row.totalCents)}`) },
      { name: 'Ventas por categoría', rows: report.categories.map(row => `${row.label}   ${row.units} unidades`) },
      { name: 'Productos más vendidos', rows: report.topProducts.map(row => `${row.label}   ${row.units} unidades`) },
    ]
    for (const section of sections) {
      if (doc.y + 48 > doc.page.height - 48) doc.addPage()
      doc.moveDown().font('Helvetica-Bold').fontSize(13).fillColor(violet).text(section.name)
      doc.moveDown(0.35).font('Helvetica').fontSize(10).fillColor(text)
      for (const row of section.rows.length ? section.rows : ['Sin ventas en el periodo.']) doc.text(row)
    }
  })
}

function csvCell(value: string) {
  const neutralized = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value
  return `"${neutralized.replaceAll('"', '""')}"`
}

export function reportCsv(report: Report) {
  const rows = [
    ['Sección', 'Indicador', 'Valor'],
    ['Periodo', 'Desde', report.from],
    ['Periodo', 'Hasta', report.to],
    ...reportMetrics(report).map(([name, value]) => ['Resumen', name, value]),
    ...report.series.map(row => ['Ventas por periodo', row.label, currency(row.totalCents)]),
    ...report.categories.map(row => ['Unidades por categoría', row.label, String(row.units)]),
    ...report.topProducts.map(row => ['Productos más vendidos', row.label, String(row.units)]),
  ]
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
