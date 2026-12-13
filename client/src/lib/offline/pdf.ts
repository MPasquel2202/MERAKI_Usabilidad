import type { PDFFont, PDFPage } from 'pdf-lib'
import type { Invoice } from '../../features/sales/model.js'
import { dateTime, methodLabel, money } from '../format.js'

export type OfflineInvoiceDocument = Invoice & {
  issuer: { name: string; city: string }
  taxRateBps: number
}

export type OfflineReportDocument = {
  from: string
  to: string
  salesCents: number
  transactions: number
  units: number
  availableProducts: number
  lowStock: number
  outOfStock: number
  series: { label: string; totalCents: number }[]
  categories: { label: string; units: number; totalCents: number }[]
  topProducts: { label: string; units: number }[]
}

const margin = 48
const pageSize: [number, number] = [595.28, 841.89]
const contentWidth = pageSize[0] - 2 * margin
const demoLegend = 'COMPROBANTE DE DEMOSTRACIÓN — SIN VALIDEZ TRIBUTARIA'

type Cell = { text: string; width: number; right?: boolean }
type RowStyle = {
  size?: number
  bold?: boolean
  color?: 'ink' | 'violet' | 'red'
  shaded?: boolean
  divider?: boolean
}

async function createLayout(title: string, subtitle: string, brand = 'MERAKI Comercial') {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  doc.setTitle(title)
  doc.setAuthor(brand)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const supported = new Set(regular.getCharacterSet())
  const colors = {
    ink: rgb(0.14, 0.11, 0.17),
    violet: rgb(0.36, 0.17, 0.51),
    red: rgb(0.62, 0.09, 0.21),
    shade: rgb(0.95, 0.92, 0.98),
    rule: rgb(0.9, 0.86, 0.93),
  }

  let page: PDFPage
  let y: number

  function wrap(text: string, font: PDFFont, size: number, width: number) {
    const clean = Array.from(text.normalize('NFC').replace(/\s+/gu, ' ').trim(), char =>
      supported.has(char.codePointAt(0)!) ? char : '?',
    ).join('')
    if (!clean) return ['']
    const lines: string[] = []
    let line = ''
    for (const word of clean.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const char of word) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    if (line) lines.push(line)
    return lines
  }

  function nextPage() {
    page = doc.addPage(pageSize)
    y = pageSize[1] - margin
    line(brand, { size: 21, bold: true, color: 'violet' })
    line(subtitle, { size: 15, bold: true })
    y -= 5
  }

  function row(cells: Cell[], style: RowStyle = {}, repeat?: () => void) {
    const { size = 10, bold: strong = false, color = 'ink', shaded = false, divider = false } = style
    const font = strong ? bold : regular
    const lineHeight = size + 4
    const inset = shaded || divider ? 6 : 0
    const columns = cells.map(cell => wrap(cell.text, font, size, cell.width - 2 * inset - 4))
    const height = Math.max(...columns.map(lines => lines.length)) * lineHeight + 2 * inset
    if (y - height < margin) {
      nextPage()
      repeat?.()
    }
    if (shaded) {
      page.drawRectangle({ x: margin, y: y - height, width: contentWidth, height, color: colors.shade })
    }
    let x = margin
    cells.forEach((cell, index) => {
      columns[index].forEach((value, lineIndex) => {
        if (!value) return
        const startX = cell.right ? x + cell.width - inset - font.widthOfTextAtSize(value, size) : x + inset
        page.drawText(value, { x: startX, y: y - inset - size - lineIndex * lineHeight, font, size, color: colors[color] })
      })
      x += cell.width
    })
    y -= height
    if (divider) {
      page.drawLine({ start: { x: margin, y }, end: { x: margin + contentWidth, y }, thickness: 0.5, color: colors.rule })
    }
  }

  function line(text: string, style?: RowStyle, right = false) {
    row([{ text, width: contentWidth, right }], style)
  }

  function block(height: number) {
    if (y - height < margin) nextPage()
  }

  nextPage()
  return {
    row, line, block,
    gap(points = 12) { y -= points },
    async file() {
      return new Blob([Uint8Array.from(await doc.save())], { type: 'application/pdf' })
    },
  }
}

export async function offlineInvoicePdf(invoice: OfflineInvoiceDocument): Promise<Blob> {
  const layout = await createLayout(`Factura de demostración ${invoice.number}`, `Comprobante ${invoice.number}`, invoice.issuer.name)
  function warning() {
    layout.line(demoLegend, { color: 'red', bold: true })
    layout.gap(7)
  }
  warning()
  layout.line(`${invoice.issuer.city} · ${dateTime(invoice.date)}`)
  layout.line(`Estado fiscal  ${invoice.status}`)
  layout.gap()
  layout.line('Cliente', { bold: true })
  layout.line(`${invoice.customer.firstName} ${invoice.customer.lastName}`)
  layout.line(`Cédula  ${invoice.customer.identification}`)
  if (invoice.customer.address) layout.line(invoice.customer.address)
  layout.gap()

  function itemCells(values: [string, string, string, string]): Cell[] {
    return [
      { text: values[0], width: contentWidth - 235 },
      { text: values[1], width: 45, right: true },
      { text: values[2], width: 90, right: true },
      { text: values[3], width: 100, right: true },
    ]
  }
  function itemHeader() {
    layout.row(itemCells(['Producto', 'Cant.', 'Precio unitario', 'Importe']), { bold: true, shaded: true, size: 9, color: 'violet' })
  }
  itemHeader()
  for (const line of invoice.lines) {
    layout.row(itemCells([
      `${line.name} · ${line.code}`,
      String(line.quantity),
      money(line.unitPriceCents),
      money(line.lineSubtotalCents),
    ]), { divider: true }, () => { warning(); itemHeader() })
  }

  layout.block(106)
  layout.gap()
  layout.line(`Subtotal  ${money(invoice.subtotalCents)}`, undefined, true)
  layout.line(`IVA (${invoice.taxRateBps / 100} %)  ${money(invoice.taxCents)}`, undefined, true)
  layout.line(`Total  ${money(invoice.totalCents)}`, { color: 'violet', bold: true, size: 14 }, true)
  layout.gap(7)
  layout.line(`Pago simulado  ${methodLabel[invoice.method]}`)
  if (invoice.receivedCents !== null && invoice.changeCents !== null) {
    layout.line(`Recibido  ${money(invoice.receivedCents)} · Cambio  ${money(invoice.changeCents)}`)
  }
  return layout.file()
}

function reportMetrics(report: OfflineReportDocument): [string, string][] {
  return [
    ['Total de ventas completadas', money(report.salesCents)],
    ['Transacciones', String(report.transactions)],
    ['Unidades vendidas', String(report.units)],
    ['Productos disponibles', String(report.availableProducts)],
    ['Productos con existencias bajas', String(report.lowStock)],
    ['Productos agotados', String(report.outOfStock)],
  ]
}

function reportSections(report: OfflineReportDocument) {
  return [
    { name: 'Ventas por periodo', rows: report.series.map(row => [row.label, money(row.totalCents)]) },
    { name: 'Ventas por categoría', rows: report.categories.map(row => [row.label, String(row.units)]) },
    { name: 'Productos más vendidos', rows: report.topProducts.map(row => [row.label, String(row.units)]) },
  ]
}

function csvCell(value: string) {
  const neutralized = /^[\t\r\n]|^\s*[=+@-]/u.test(value) ? `'${value}` : value
  return `"${neutralized.replaceAll('"', '""')}"`
}

export async function offlineReportFile(report: OfflineReportDocument, format: 'pdf' | 'csv'): Promise<Blob> {
  const sections = reportSections(report)
  if (format === 'csv') {
    const rows = [
      ['Sección', 'Indicador', 'Valor'],
      ['Periodo', 'Desde', report.from],
      ['Periodo', 'Hasta', report.to],
      ...reportMetrics(report).map(([label, value]) => ['Resumen', label, value]),
      ...sections.flatMap(section => section.rows.map(([label, value]) => [section.name, label, value])),
    ]
    return new Blob(['\uFEFF', rows.map(row => row.map(csvCell).join(',')).join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' })
  }

  const layout = await createLayout('Reporte de ventas de demostración', 'Reporte de ventas')
  layout.line(`${report.from} a ${report.to} · Hora de Ecuador`)
  layout.line('Datos de demostración del dispositivo', { color: 'violet' })
  layout.gap()
  function metric(label: string, value: string) {
    layout.row([{ text: label, width: contentWidth - 102 }, { text: value, width: 102, right: true }], { divider: true })
  }
  for (const [label, value] of reportMetrics(report)) metric(label, value)
  for (const section of sections) {
    layout.block(57)
    layout.gap()
    layout.line(section.name, { size: 13, color: 'violet', bold: true })
    for (const [label, value] of section.rows) metric(label, value)
    if (section.rows.length === 0) layout.line('Sin ventas en el periodo.')
  }
  return layout.file()
}
