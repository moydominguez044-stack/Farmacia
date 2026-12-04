import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { dinero, fecha, hoyISO } from '../lib/formato.js'
import { Campo, Cargando, MensajeError, Modal, useAviso, useCarga } from '../componentes/ui.jsx'

export default function Compras() {
  const [nueva, setNueva] = useState(false)
  const [ver, setVer] = useState(null)
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/compras'))

  return (
    <>
      <div className="filtros"><button className="btn" onClick={() => setNueva(true)}>+ Registrar compra</button></div>
      <MensajeError msg={error} />
      {cargando && !datos ? <Cargando /> : (
        <div className="tarjeta sin-padding">
          <table className="tabla tabla-click">
            <thead><tr><th>Fecha</th><th>Proveedor</th><th>Factura</th><th>Líneas</th><th className="der">Total</th></tr></thead>
            <tbody>
              {(datos || []).map((c) => (
                <tr key={c.id} onClick={async () => setVer(await api.get(`/compras/${c.id}`))}>
                  <td>{fecha(c.fecha)}</td><td>{c.proveedor || '—'}</td><td>{c.numero_factura || '—'}</td><td>{c.lineas}</td><td className="der">{dinero(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {datos?.length === 0 && <div className="vacio">Aún no hay compras registradas</div>}
        </div>
      )}
      {nueva && <NuevaCompra onCerrar={() => setNueva(false)} onGuardada={() => { setNueva(false); recargar() }} />}
      {ver && (
        <Modal titulo={`Compra ${ver.numero_factura || ''} — ${ver.proveedor || 'Sin proveedor'}`} onCerrar={() => setVer(null)} ancho={720}>
          <p className="tenue">{fecha(ver.fecha)} {ver.notas && `· ${ver.notas}`}</p>
          <table className="tabla">
            <thead><tr><th>Producto</th><th>Lote</th><th>Vence</th><th className="der">Cant.</th><th className="der">Costo</th></tr></thead>
            <tbody>{ver.detalle.map((d) => (
              <tr key={d.id}><td>{d.nombre}</td><td>{d.numero_lote || '—'}</td><td>{fecha(d.fecha_vencimiento)}</td><td className="der">{d.cantidad}</td><td className="der">{dinero(d.costo_unitario)}</td></tr>
            ))}</tbody>
          </table>
          <div className="fila total"><span>Total</span><span>{dinero(ver.total)}</span></div>
        </Modal>
      )}
    </>
  )
}

function NuevaCompra({ onCerrar, onGuardada }) {
  const avisar = useAviso()
  const { datos: proveedores } = useCarga(() => api.get('/proveedores'))
  const [cab, setCab] = useState({ proveedor_id: '', numero_factura: '', fecha: hoyISO(), notas: '' })
  const [lineas, setLineas] = useState([])
  const [q, setQ] = useState('')
  const [res, setRes] = useState([])
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (!q.trim()) return setRes([])
    const t = setTimeout(() => api.get(`/productos?q=${encodeURIComponent(q)}`).then(setRes).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [q])

  const agregar = (p) => {
    setLineas([...lineas, { producto: p, cantidad: 1, costo_unitario: p.costo || 0, numero_lote: '', fecha_vencimiento: '', precio_venta: p.precio_venta }])
    setQ(''); setRes([])
  }
  const cambiar = (i, k, v) => setLineas(lineas.map((l, j) => j === i ? { ...l, [k]: v } : l))
  const total = lineas.reduce((s, l) => s + Number(l.cantidad || 0) * Number(l.costo_unitario || 0), 0)

  const guardar = async () => {
    setOcupado(true)
    try {
      await api.post('/compras', {
        ...cab, proveedor_id: cab.proveedor_id || null, fecha: cab.fecha || null,
        lineas: lineas.map((l) => ({
          producto_id: l.producto.id, cantidad: Number(l.cantidad), costo_unitario: Number(l.costo_unitario),
          numero_lote: l.numero_lote, fecha_vencimiento: l.fecha_vencimiento || null, precio_venta: Number(l.precio_venta),
        })),
      })
      avisar('Compra registrada: el stock fue actualizado'); onGuardada()
    } catch (e) { avisar(e.message, 'error') }
    setOcupado(false)
  }

  return (
    <Modal titulo="Registrar compra" onCerrar={onCerrar} ancho={980}>
      <div className="grilla">
        <Campo etiqueta="Proveedor">
          <select value={cab.proveedor_id} onChange={(e) => setCab({ ...cab, proveedor_id: e.target.value })}>
            <option value="">— Sin proveedor —</option>
            {(proveedores || []).filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="N° factura"><input value={cab.numero_factura} onChange={(e) => setCab({ ...cab, numero_factura: e.target.value })} /></Campo>
        <Campo etiqueta="Fecha"><input type="date" value={cab.fecha} onChange={(e) => setCab({ ...cab, fecha: e.target.value })} /></Campo>
      </div>
      <div className="relativo">
        <input className="buscador" placeholder="🔍 Agregar producto a la compra…" value={q} onChange={(e) => setQ(e.target.value)} />
        {res.length > 0 && <div className="resultados flotante">{res.map((p) => (
          <button key={p.id} className="resultado" onClick={() => agregar(p)}><div><strong>{p.nombre}</strong><div className="tenue peq">{p.presentacion}</div></div><div className="tenue peq">Stock {p.stock}</div></button>
        ))}</div>}
      </div>
      <div className="desplazable">
        <table className="tabla tabla-form">
          <thead><tr><th>Producto</th><th>Cant.</th><th>Costo u.</th><th>Lote</th><th>Vence</th><th>Precio venta</th><th></th></tr></thead>
          <tbody>{lineas.map((l, i) => (
            <tr key={i}>
              <td>{l.producto.nombre}</td>
              <td><input type="number" min="1" value={l.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value)} /></td>
              <td><input type="number" min="0" step="0.01" value={l.costo_unitario} onChange={(e) => cambiar(i, 'costo_unitario', e.target.value)} /></td>
              <td><input value={l.numero_lote} onChange={(e) => cambiar(i, 'numero_lote', e.target.value)} /></td>
              <td><input type="date" value={l.fecha_vencimiento} onChange={(e) => cambiar(i, 'fecha_vencimiento', e.target.value)} /></td>
              <td><input type="number" min="0" step="0.01" value={l.precio_venta} onChange={(e) => cambiar(i, 'precio_venta', e.target.value)} /></td>
              <td><button className="btn-icono" onClick={() => setLineas(lineas.filter((_, j) => j !== i))}>🗑️</button></td>
            </tr>
          ))}</tbody>
        </table>
        {!lineas.length && <div className="vacio peq">Busque y agregue los productos de la factura</div>}
      </div>
      <Campo etiqueta="Notas"><input value={cab.notas} onChange={(e) => setCab({ ...cab, notas: e.target.value })} /></Campo>
      <div className="acciones">
        <strong className="total-grande">Total: {dinero(total)}</strong>
        <button className="btn" disabled={!lineas.length || ocupado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar compra'}</button>
      </div>
    </Modal>
  )
}
