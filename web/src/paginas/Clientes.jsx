import { useState } from 'react'
import { api } from '../lib/api.js'
import { dinero, fecha, fechaHora, hoyISO } from '../lib/formato.js'
import { Campo, Cargando, MensajeError, Modal, useAviso, useCarga } from '../componentes/ui.jsx'

const VACIO = { nombre: '', cedula: '', telefono: '', correo: '', direccion: '', notas: '' }

export default function Clientes() {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(null)
  const { datos, error, cargando, recargar } = useCarga(() => api.get(`/clientes?q=${encodeURIComponent(q)}`), [q])

  return (
    <>
      <div className="filtros">
        <input className="buscador" placeholder="🔍 Buscar por nombre, cédula o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" onClick={() => setAbierto(VACIO)}>+ Nuevo cliente</button>
      </div>
      <MensajeError msg={error} />
      {cargando && !datos ? <Cargando /> : (
        <div className="tarjeta sin-padding">
          <table className="tabla tabla-click">
            <thead><tr><th>Nombre</th><th>Cédula</th><th>Teléfono</th><th className="der">Recetas</th><th className="der">Compras</th></tr></thead>
            <tbody>{(datos || []).map((c) => (
              <tr key={c.id} onClick={() => setAbierto(c)}>
                <td><strong>{c.nombre}</strong></td><td>{c.cedula}</td><td>{c.telefono}</td>
                <td className="der">{c.num_recetas}</td><td className="der">{c.num_compras}</td>
              </tr>
            ))}</tbody>
          </table>
          {datos?.length === 0 && <div className="vacio">Sin clientes</div>}
        </div>
      )}
      {abierto && <FichaCliente cliente={abierto} onCerrar={() => setAbierto(null)} onCambio={recargar} />}
    </>
  )
}

function FichaCliente({ cliente, onCerrar, onCambio }) {
  const avisar = useAviso()
  const [c, setC] = useState({ ...VACIO, ...cliente })
  const [id, setId] = useState(cliente.id)
  const { datos: ficha, recargar } = useCarga(() => (id ? api.get(`/clientes/${id}`) : Promise.resolve(null)), [id])
  const [receta, setReceta] = useState({ medico: '', fecha: hoyISO(), detalle: '', notas: '' })
  const cambiar = (k) => (e) => setC({ ...c, [k]: e.target.value })

  const guardar = async (e) => {
    e.preventDefault()
    try {
      const r = id ? await api.put(`/clientes/${id}`, c) : await api.post('/clientes', c)
      setId(r.id); onCambio(); avisar('Cliente guardado')
    } catch (e) { avisar(e.message, 'error') }
  }
  const agregarReceta = async () => {
    try {
      await api.post(`/clientes/${id}/recetas`, receta)
      setReceta({ medico: '', fecha: hoyISO(), detalle: '', notas: '' }); recargar(); onCambio(); avisar('Receta registrada')
    } catch (e) { avisar(e.message, 'error') }
  }
  const borrarReceta = async (rid) => {
    if (!confirm('¿Eliminar esta receta?')) return
    await api.del(`/recetas/${rid}`); recargar(); onCambio()
  }

  return (
    <Modal titulo={id ? c.nombre : 'Nuevo cliente'} onCerrar={onCerrar} ancho={780}>
      <form onSubmit={guardar} className="grilla">
        <Campo etiqueta="Nombre *" ancho={2}><input required value={c.nombre} onChange={cambiar('nombre')} /></Campo>
        <Campo etiqueta="Cédula"><input value={c.cedula} onChange={cambiar('cedula')} /></Campo>
        <Campo etiqueta="Teléfono"><input value={c.telefono} onChange={cambiar('telefono')} /></Campo>
        <Campo etiqueta="Correo"><input type="email" value={c.correo} onChange={cambiar('correo')} /></Campo>
        <Campo etiqueta="Dirección"><input value={c.direccion} onChange={cambiar('direccion')} /></Campo>
        <Campo etiqueta="Notas (alergias, indicaciones)" ancho={3}><input value={c.notas} onChange={cambiar('notas')} /></Campo>
        <div className="acciones" style={{ gridColumn: '1 / -1' }}><button className="btn">Guardar cliente</button></div>
      </form>

      {id && ficha && (
        <>
          <div className="seccion">
            <h4>Recetas médicas</h4>
            <div className="grilla">
              <Campo etiqueta="Médico"><input value={receta.medico} onChange={(e) => setReceta({ ...receta, medico: e.target.value })} /></Campo>
              <Campo etiqueta="Fecha"><input type="date" value={receta.fecha} onChange={(e) => setReceta({ ...receta, fecha: e.target.value })} /></Campo>
              <Campo etiqueta="Notas"><input value={receta.notas} onChange={(e) => setReceta({ ...receta, notas: e.target.value })} /></Campo>
              <Campo etiqueta="Medicamentos indicados" ancho={3}>
                <textarea rows="2" value={receta.detalle} onChange={(e) => setReceta({ ...receta, detalle: e.target.value })} />
              </Campo>
            </div>
            <div className="acciones"><button className="btn btn-sec" disabled={!receta.detalle.trim() && !receta.medico.trim()} onClick={agregarReceta}>+ Agregar receta</button></div>
            {ficha.recetas.map((r) => (
              <div key={r.id} className="item-receta">
                <div><strong>{fecha(r.fecha)}</strong> · {r.medico || 'Sin médico'}<div>{r.detalle}</div>{r.notas && <div className="tenue peq">{r.notas}</div>}</div>
                <button className="btn-icono" onClick={() => borrarReceta(r.id)}>🗑️</button>
              </div>
            ))}
          </div>
          <div className="seccion">
            <h4>Últimas compras</h4>
            <table className="tabla"><tbody>{ficha.ventas.map((v) => (
              <tr key={v.id} className={v.estado === 'anulada' ? 'tachado' : ''}><td>#{v.numero}</td><td>{fechaHora(v.fecha)}</td><td className="der">{dinero(v.total)}</td></tr>
            ))}</tbody></table>
            {!ficha.ventas.length && <div className="vacio peq">Sin compras registradas</div>}
          </div>
        </>
      )}
    </Modal>
  )
}
