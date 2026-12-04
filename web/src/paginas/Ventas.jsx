import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { dinero } from '../lib/formato.js'
import { Campo, Modal, useAviso } from '../componentes/ui.jsx'
import Recibo from '../componentes/Recibo.jsx'

export default function Ventas() {
  const avisar = useAviso()
  const buscador = useRef(null)
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState([])
  const [carrito, setCarrito] = useState([]) // [{producto, cantidad}]
  const [cliente, setCliente] = useState(null)
  const [recetas, setRecetas] = useState([])
  const [recetaId, setRecetaId] = useState('')
  const [recetaVerificada, setRecetaVerificada] = useState(false)
  const [descuento, setDescuento] = useState(0)
  const [metodo, setMetodo] = useState('efectivo')
  const [pagoCon, setPagoCon] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [recibo, setRecibo] = useState(null)
  const [elegirCliente, setElegirCliente] = useState(false)

  // Búsqueda de productos (con pequeña espera mientras escribe)
  useEffect(() => {
    if (!q.trim()) return setResultados([])
    const t = setTimeout(() => api.get(`/productos?q=${encodeURIComponent(q)}`).then(setResultados).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [q])

  // Recetas del cliente elegido
  useEffect(() => {
    setRecetaId('')
    if (cliente) api.get(`/clientes/${cliente.id}/recetas`).then(setRecetas).catch(() => setRecetas([]))
    else setRecetas([])
  }, [cliente])

  const agregar = (p) => {
    if (p.stock <= 0) return avisar(`${p.nombre} no tiene stock disponible`, 'error')
    setCarrito((c) => {
      const ya = c.find((x) => x.producto.id === p.id)
      if (ya) return c.map((x) => x.producto.id === p.id ? { ...x, cantidad: Math.min(x.cantidad + 1, p.stock) } : x)
      return [...c, { producto: p, cantidad: 1 }]
    })
    setQ(''); setResultados([]); buscador.current?.focus()
  }

  // Enter en el buscador: si coincide un código de barras exacto, se agrega directo
  const alPresionar = async (e) => {
    if (e.key !== 'Enter' || !q.trim()) return
    e.preventDefault()
    const lista = await api.get(`/productos?q=${encodeURIComponent(q)}`)
    const exacto = lista.find((p) => p.codigo && p.codigo.toLowerCase() === q.trim().toLowerCase())
    if (exacto) agregar(exacto)
    else if (lista.length === 1) agregar(lista[0])
  }

  const cambiarCantidad = (id, cant) =>
    setCarrito((c) => c.map((x) => x.producto.id === id ? { ...x, cantidad: Math.max(1, Math.min(Number(cant) || 1, x.producto.stock)) } : x))
  const quitar = (id) => setCarrito((c) => c.filter((x) => x.producto.id !== id))

  const subtotal = useMemo(() => carrito.reduce((s, x) => s + x.cantidad * Number(x.producto.precio_venta), 0), [carrito])
  const total = Math.max(0, subtotal - Number(descuento || 0))
  const cambio = metodo === 'efectivo' ? Math.max(0, Number(pagoCon || 0) - total) : 0
  const necesitaReceta = carrito.some((x) => x.producto.requiere_receta)

  const cobrar = async () => {
    if (!carrito.length) return
    if (necesitaReceta && !recetaId && !recetaVerificada)
      return avisar('Hay productos que requieren receta: elija una receta o confirme que la vio', 'error')
    const pago = metodo === 'efectivo' ? Number(pagoCon || total) : total
    setOcupado(true)
    try {
      const venta = await api.post('/ventas', {
        cliente_id: cliente?.id || null,
        receta_id: recetaId || null,
        receta_verificada: recetaVerificada,
        lineas: carrito.map((x) => ({ producto_id: x.producto.id, cantidad: x.cantidad })),
        descuento: Number(descuento || 0),
        metodo_pago: metodo,
        pago_con: pago,
      })
      setRecibo(venta)
      setCarrito([]); setCliente(null); setDescuento(0); setPagoCon(''); setRecetaVerificada(false)
      avisar(`Venta #${venta.numero} registrada`)
    } catch (e) { avisar(e.message, 'error') }
    setOcupado(false)
  }

  return (
    <div className="pos">
      <section className="pos-izq">
        <input ref={buscador} className="buscador" autoFocus placeholder="🔍 Buscar por nombre, genérico o escanear código…"
          value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={alPresionar} />
        {resultados.length > 0 && (
          <div className="resultados">
            {resultados.map((p) => (
              <button key={p.id} className="resultado" onClick={() => agregar(p)} disabled={p.stock <= 0}>
                <div>
                  <strong>{p.nombre}</strong> {p.requiere_receta && <span className="etiqueta-roja">Receta</span>}
                  <div className="tenue peq">{[p.nombre_generico, p.presentacion].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="der">
                  <strong>{dinero(p.precio_venta)}</strong>
                  <div className={`peq ${p.stock <= 0 ? 'rojo' : 'tenue'}`}>Stock: {p.stock}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="tarjeta">
          {carrito.length === 0 ? <div className="vacio">Agregue productos para comenzar la venta</div> : (
            <table className="tabla">
              <thead><tr><th>Producto</th><th>Cant.</th><th className="der">Precio</th><th className="der">Subtotal</th><th></th></tr></thead>
              <tbody>
                {carrito.map(({ producto: p, cantidad }) => (
                  <tr key={p.id}>
                    <td>{p.nombre}{p.requiere_receta && <span className="etiqueta-roja">Receta</span>}<div className="tenue peq">{p.presentacion}</div></td>
                    <td><input type="number" className="input-cant" min="1" max={p.stock} value={cantidad} onChange={(e) => cambiarCantidad(p.id, e.target.value)} /></td>
                    <td className="der">{dinero(p.precio_venta)}</td>
                    <td className="der">{dinero(cantidad * p.precio_venta)}</td>
                    <td><button className="btn-icono" onClick={() => quitar(p.id)}>🗑️</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <aside className="pos-der tarjeta">
        <Campo etiqueta="Cliente">
          <div className="fila-campos">
            <input readOnly value={cliente?.nombre || 'Consumidor final'} onClick={() => setElegirCliente(true)} />
            {cliente && <button className="btn-icono" onClick={() => setCliente(null)}>✕</button>}
          </div>
        </Campo>

        {necesitaReceta && (
          <div className="caja-receta">
            <strong>⚕️ Requiere receta</strong>
            {recetas.length > 0 && (
              <select value={recetaId} onChange={(e) => setRecetaId(e.target.value)}>
                <option value="">— Elegir receta del cliente —</option>
                {recetas.map((r) => <option key={r.id} value={r.id}>{r.fecha} · {r.medico || 'Sin médico'}</option>)}
              </select>
            )}
            <label className="check"><input type="checkbox" checked={recetaVerificada} onChange={(e) => setRecetaVerificada(e.target.checked)} /> Vi la receta física</label>
          </div>
        )}

        <div className="fila"><span>Subtotal</span><span>{dinero(subtotal)}</span></div>
        <Campo etiqueta="Descuento"><input type="number" min="0" step="0.01" value={descuento} onChange={(e) => setDescuento(e.target.value)} /></Campo>
        <div className="fila total"><span>Total</span><span>{dinero(total)}</span></div>

        <Campo etiqueta="Método de pago">
          <div className="segmentos">
            {['efectivo', 'tarjeta', 'transferencia'].map((m) => (
              <button key={m} className={metodo === m ? 'activo' : ''} onClick={() => setMetodo(m)}>{m}</button>
            ))}
          </div>
        </Campo>
        {metodo === 'efectivo' && (
          <>
            <Campo etiqueta="Paga con"><input type="number" min="0" step="0.01" placeholder={total.toFixed(2)} value={pagoCon} onChange={(e) => setPagoCon(e.target.value)} /></Campo>
            <div className="fila"><span>Cambio</span><strong>{dinero(cambio)}</strong></div>
          </>
        )}
        <button className="btn btn-bloque btn-grande" disabled={!carrito.length || ocupado} onClick={cobrar}>
          {ocupado ? 'Registrando…' : `Cobrar ${dinero(total)}`}
        </button>
      </aside>

      {elegirCliente && <ElegirCliente onElegir={(c) => { setCliente(c); setElegirCliente(false) }} onCerrar={() => setElegirCliente(false)} />}
      {recibo && (
        <Modal titulo="Venta registrada" onCerrar={() => setRecibo(null)} ancho={420}>
          <Recibo venta={recibo} />
          <div className="acciones">
            <button className="btn btn-sec" onClick={() => setRecibo(null)}>Nueva venta</button>
            <button className="btn" onClick={() => window.print()}>🖨️ Imprimir</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function ElegirCliente({ onElegir, onCerrar }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState([])
  const [nuevo, setNuevo] = useState(false)
  const [nombre, setNombre] = useState('')
  const avisar = useAviso()
  useEffect(() => {
    const t = setTimeout(() => api.get(`/clientes?q=${encodeURIComponent(q)}`).then(setLista).catch(() => {}), 200)
    return () => clearTimeout(t)
  }, [q])
  const crear = async () => {
    try { onElegir(await api.post('/clientes', { nombre })) } catch (e) { avisar(e.message, 'error') }
  }
  return (
    <Modal titulo="Elegir cliente" onCerrar={onCerrar}>
      {nuevo ? (
        <>
          <Campo etiqueta="Nombre del cliente"><input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
          <div className="acciones"><button className="btn btn-sec" onClick={() => setNuevo(false)}>Volver</button><button className="btn" onClick={crear} disabled={!nombre.trim()}>Crear y usar</button></div>
        </>
      ) : (
        <>
          <div className="fila-campos">
            <input autoFocus placeholder="Buscar por nombre, cédula o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn" onClick={() => { setNuevo(true); setNombre(q) }}>+ Nuevo</button>
          </div>
          <div className="lista-sel">
            {lista.map((c) => (
              <button key={c.id} className="resultado" onClick={() => onElegir(c)}>
                <div><strong>{c.nombre}</strong><div className="tenue peq">{[c.cedula, c.telefono].filter(Boolean).join(' · ')}</div></div>
                <div className="tenue peq">{c.num_recetas} recetas</div>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
