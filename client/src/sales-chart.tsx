import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money } from './lib/format.js'

export default function SalesChart({ series }: { series: { label: string; totalCents: number }[] }) {
  return <ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <BarChart data={series} margin={{ top: 8, right: 7, bottom: 3, left: 0 }}>
      <CartesianGrid vertical={false} stroke="#e8e0ee" strokeDasharray="3 3" />
      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#645b70', fontSize: 11 }} minTickGap={16} />
      <YAxis width={50} tickFormatter={(value: number) => money(value)} tickLine={false} axisLine={false} tick={{ fill: '#645b70', fontSize: 10 }} />
      <Tooltip formatter={(value) => [money(Number(value)), 'Ventas']} />
      <Bar dataKey="totalCents" fill="#8e4ec6" radius={[4, 4, 0, 0]} maxBarSize={38} isAnimationActive={false} />
    </BarChart>
  </ResponsiveContainer>
}
