import { useState } from 'react'
import { api } from '../lib/api.js'
import { Campo, Cargando, MensajeError, Modal, useAviso, useCarga } from '../componentes/ui.jsx'

const VACIO = { nombre: '', ruc: '', contacto: '', telefono: '', correo: '', direccion: '', activo: true }

export default function Proveedores() {
  const avisar = useAviso()
  const [edit, setEdit] = useState(null)
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/proveedores'))

  const guardar = async (e) => {
    e.preventDefault()
    try {
      edit.id ? await api.put(`/proveedores/${edit.id}`, edit) : await api.post('/proveedores', edit)
      setEdit(null); recargar(); avisar('Proveedor guardado')
    } catch (e) { avisar(e.message, 'error') }
  }
  const c = (k) => (e) => setEdit({ ...edit, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  return (
    <>
      <div className="filtros"><button className="btn" onClick={() => setEdit(VACIO)}>+ Nuevo proveedor</button></div>
      <MensajeError msg={error} />
      {cargando && !datos ? <Cargando /> : (
        <div className="tarjeta sin-padding">
          <table className="tabla tabla-click">
            <thead><tr><th>Nombre</th><th>Contacto</th><th>Teléfono</th><th>RUC</th><th className="der">Compras</th></tr></thead>
            <tbody>{(datos || []).map((p) => (
              <tr key={p.id} onClick={() => setEdit(p)} className={!p.activo ? 'tachado' : ''}>
                <td><strong>{p.nombre}</strong></td><td>{p.contacto}</td>
                <td>{p.telefono && <a href={`tel:${p.telefono}`} onClick={(e) => e.stopPropagation()}>{p.telefono}</a>}</td>
                <td>{p.ruc}</td><td className="der">{p.num_compras}</td>
              </tr>
            ))}</tbody>
          </table>
          {datos?.length === 0 && <div className="vacio">Sin proveedores todavía</div>}
        </div>
      )}
      {edit && (
        <Modal titulo={edit.id ? edit.nombre : 'Nuevo proveedor'} onCerrar={() => setEdit(null)}>
          <form onSubmit={guardar} className="grilla">
            <Campo etiqueta="Nombre *" ancho={2}><input required value={edit.nombre} onChange={c('nombre')} /></Campo>
            <Campo etiqueta="RUC"><input value={edit.ruc} onChange={c('ruc')} /></Campo>
            <Campo etiqueta="Persona de contacto"><input value={edit.contacto} onChange={c('contacto')} /></Campo>
            <Campo etiqueta="Teléfono"><input value={edit.telefono} onChange={c('telefono')} /></Campo>
            <Campo etiqueta="Correo"><input type="email" value={edit.correo} onChange={c('correo')} /></Campo>
            <Campo etiqueta="Dirección" ancho={3}><input value={edit.direccion} onChange={c('direccion')} /></Campo>
            <label className="check"><input type="checkbox" checked={edit.activo} onChange={c('activo')} /> Activo</label>
            <div className="acciones" style={{ gridColumn: '1 / -1' }}><button className="btn">Guardar</button></div>
          </form>
        </Modal>
      )}
    </>
  )
}
