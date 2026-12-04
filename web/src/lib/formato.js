let moneda = 'C$'
export const fijarMoneda = (m) => { moneda = m || 'C$' }

export const dinero = (n) =>
  `${moneda} ${Number(n || 0).toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const fecha = (f) => {
  if (!f) return '—'
  const d = f.length === 10 ? new Date(f + 'T12:00:00') : new Date(f)
  return d.toLocaleDateString('es-NI', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const fechaHora = (f) =>
  f ? new Date(f).toLocaleString('es-NI', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const hoyISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
