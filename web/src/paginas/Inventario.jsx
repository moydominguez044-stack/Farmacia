import { useState } from 'react'
import { api } from '../lib/api.js'
import { dinero, fecha } from '../lib/formato.js'
import { useApp } from '../lib/contexto.js'
import { Campo, Cargando, MensajeError, Modal, useAviso, useCarga } from '../componentes/ui.jsx'

const VACIO = { codigo: '', nombre: '', nombre_generico: '', presentacion: '', laboratorio: '', categoria: 'General',
  requiere_receta: false, precio_venta: 0, costo: 0, stock_minimo: 0, activo: true }

export default function Inventario() {
  const { usuario } = useApp()
  const puedeEditar = ['admin', 'bodega'].includes(usuario.rol)
  const [q, setQ] = useState('')
  const [inactivos, setInactivos] = useState(false)
  const [abierto, setAbierto] = useState(null) // producto o VACIO
  const { datos, error, cargando, recargar } = useCarga(
    () => api.get(`/productos?q=${encodeURIComponent(q)}&incluir_inactivos=${inactivos}`), [q, inactivos])

  return (
    <>
      <div className="filtros">
        <input className="buscador" placeholder="🔍 Buscar producto o código" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="check"><input type="checkbox" checked={inactivos} onChange={(e) => setInactivos(e.target.checked)} /> Ver inactivos</label>
        {puedeEditar && <button className="btn" onClick={() => setAbierto(VACIO)}>+ Nuevo producto</button>}
      </div>
      <MensajeError msg={error} />
      {cargando && !datos ? <Cargando /> : (
        <div className="tarjeta sin-padding">
          <table className="tabla tabla-click">
            <thead><tr><th>Producto</th><th>Categoría</th><th className="der">Precio</th><th className="der">Stock</th><th>Próx. venc.</th></tr></thead>
            <tbody>
              {(datos || []).map((p) => (
                <tr key={p.id} onClick={() => setAbierto(p)} className={!p.activo ? 'tachado' : ''}>
                  <td>
                    <strong>{p.nombre}</strong> {p.requiere_receta && <span className="etiqueta-roja">Receta</span>}
                    <div className="tenue peq">{[p.codigo, p.nombre_generico, p.presentacion].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td>{p.categoria}</td>
                  <td className="der">{dinero(p.precio_venta)}</td>
                  <td className={`der ${p.stock_minimo > 0 && p.stock <= p.stock_minimo ? 'rojo' : ''}`}>
                    {p.stock}{p.stock_vencido > 0 && <div className="peq rojo">{p.stock_vencido} vencidos</div>}
                  </td>
                  <td>{fecha(p.proximo_vencimiento)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {datos?.length === 0 && <div className="vacio">No hay productos. {puedeEditar && 'Agregue el primero con "+ Nuevo producto".'}</div>}
        </div>
      )}
      {abierto && <FichaProducto producto={abierto} puedeEditar={puedeEditar}
        onCerrar={() => setAbierto(null)} onGuardado={() => { recargar() }} />}
    </>
  )
}

function FichaProducto({ producto, puedeEditar, onCerrar, onGuardado }) {
  const avisar = useAviso()
  const [p, setP] = useState({ ...VACIO, ...producto, codigo: producto.codigo || '' })
  const [id, setId] = useState(producto.id)
  const cambiar = (k) => (e) => setP({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const guardar = async (e) => {
    e.preventDefault()
    const datos = { ...p, precio_venta: Number(p.precio_venta), costo: Number(p.costo), stock_minimo: Number(p.stock_minimo) }
    try {
      const r = id ? await api.put(`/productos/${id}`, datos) : await api.post('/productos', datos)
      setId(r.id); onGuardado(); avisar('Producto guardado')
    } catch (e) { avisar(e.message, 'error') }
  }

  return (
    <Modal titulo={id ? p.nombre : 'Nuevo producto'} onCerrar={onCerrar} ancho={760}>
      <form onSubmit={guardar}>
        <fieldset disabled={!puedeEditar} className="grilla">
          <Campo etiqueta="Nombre comercial *" ancho={2}><input required value={p.nombre} onChange={cambiar('nombre')} /></Campo>
          <Campo etiqueta="Código de barras"><input value={p.codigo} onChange={cambiar('codigo')} /></Campo>
          <Campo etiqueta="Genérico / principio activo" ancho={2}><input value={p.nombre_generico} onChange={cambiar('nombre_generico')} /></Campo>
          <Campo etiqueta="Presentación"><input placeholder="Tabletas 500 mg x 10" value={p.presentacion} onChange={cambiar('presentacion')} /></Campo>
          <Campo etiqueta="Laboratorio"><input value={p.laboratorio} onChange={cambiar('laboratorio')} /></Campo>
          <Campo etiqueta="Categoría"><input list="categorias" value={p.categoria} onChange={cambiar('categoria')} /></Campo>
          <Campo etiqueta="Stock mínimo"><input type="number" min="0" value={p.stock_minimo} onChange={cambiar('stock_minimo')} /></Campo>
          <Campo etiqueta="Costo"><input type="number" min="0" step="0.01" value={p.costo} onChange={cambiar('costo')} /></Campo>
          <Campo etiqueta="Precio de venta *"><input type="number" min="0" step="0.01" required value={p.precio_venta} onChange={cambiar('precio_venta')} /></Campo>
          <div className="campo checks">
            <label className="check"><input type="checkbox" checked={p.requiere_receta} onChange={cambiar('requiere_receta')} /> Requiere receta</label>
            <label className="check"><input type="checkbox" checked={p.activo} onChange={cambiar('activo')} /> Activo</label>
          </div>
        </fieldset>
        <datalist id="categorias">
          {['General', 'Analgésicos', 'Antibióticos', 'Antigripales', 'Vitaminas', 'Cuidado personal', 'Bebés', 'Material de curación', 'Controlados'].map((c) => <option key={c} value={c} />)}
        </datalist>
        {puedeEditar && <div className="acciones"><button className="btn">Guardar producto</button></div>}
      </form>
      {id && <Lotes productoId={id} puedeEditar={puedeEditar} onCambio={onGuardado} />}
    </Modal>
  )
}

function Lotes({ productoId, puedeEditar, onCambio }) {
  const avisar = useAviso()
  const { datos: lotes, recargar } = useCarga(() => api.get(`/productos/${productoId}/lotes`), [productoId])
  const [nuevo, setNuevo] = useState({ numero_lote: '', fecha_vencimiento: '', cantidad: '', costo_unitario: '' })

  const agregar = async () => {
    try {
      await api.post(`/productos/${productoId}/lotes`, {
        numero_lote: nuevo.numero_lote, fecha_vencimiento: nuevo.fecha_vencimiento || null,
        cantidad: Number(nuevo.cantidad), costo_unitario: Number(nuevo.costo_unitario || 0),
      })
      setNuevo({ numero_lote: '', fecha_vencimiento: '', cantidad: '', costo_unitario: '' })
      recargar(); onCambio(); avisar('Stock agregado')
    } catch (e) { avisar(e.message, 'error') }
  }
  const ajustar = async (l) => {
    const c = prompt(`Nueva cantidad para el lote ${l.numero_lote || ''} (conteo físico):`, l.cantidad)
    if (c === null) return
    try { await api.put(`/lotes/${l.id}`, { cantidad: Number(c) }); recargar(); onCambio(); avisar('Lote ajustado') }
    catch (e) { avisar(e.message, 'error') }
  }

  return (
    <div className="seccion">
      <h4>Lotes y existencias</h4>
      <table className="tabla">
        <thead><tr><th>Lote</th><th>Vence</th><th className="der">Cantidad</th><th></th></tr></thead>
        <tbody>
          {(lotes || []).map((l) => (
            <tr key={l.id} className={l.vencido ? 'fila-roja' : ''}>
              <td>{l.numero_lote || '—'}</td>
              <td>{fecha(l.fecha_vencimiento)} {l.vencido && <span className="etiqueta-roja">Vencido</span>}</td>
              <td className="der">{l.cantidad}</td>
              <td className="der">{puedeEditar && <button className="btn btn-sec btn-peq" onClick={() => ajustar(l)}>Ajustar</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {lotes?.length === 0 && <div className="vacio peq">Sin lotes. Registre una compra o agregue stock inicial aquí.</div>}
      {puedeEditar && (
        <div className="fila-campos agregar-lote">
          <input placeholder="N° lote" value={nuevo.numero_lote} onChange={(e) => setNuevo({ ...nuevo, numero_lote: e.target.value })} />
          <input type="date" title="Vencimiento" value={nuevo.fecha_vencimiento} onChange={(e) => setNuevo({ ...nuevo, fecha_vencimiento: e.target.value })} />
          <input type="number" min="1" placeholder="Cantidad" value={nuevo.cantidad} onChange={(e) => setNuevo({ ...nuevo, cantidad: e.target.value })} />
          <input type="number" min="0" step="0.01" placeholder="Costo u." value={nuevo.costo_unitario} onChange={(e) => setNuevo({ ...nuevo, costo_unitario: e.target.value })} />
          <button className="btn" disabled={!nuevo.cantidad} onClick={agregar}>+ Stock</button>
        </div>
      )}
    </div>
  )
}
