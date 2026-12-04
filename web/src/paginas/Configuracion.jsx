import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { useApp } from '../lib/contexto.js'
import { PANTALLAS, ICONOS } from '../config/pantallas.js'
import { Campo, Modal, useAviso, useCarga } from '../componentes/ui.jsx'
import BotonApp from '../componentes/BotonApp.jsx'

export default function Configuracion() {
  const [pestana, setPestana] = useState('botones')
  return (
    <>
      <div className="pestanas">
        {[['botones', '🔘 Botones'], ['farmacia', '🏥 Datos de la farmacia'], ['usuarios', '👤 Usuarios']].map(([k, t]) => (
          <button key={k} className={pestana === k ? 'activo' : ''} onClick={() => setPestana(k)}>{t}</button>
        ))}
      </div>
      {pestana === 'botones' && <EditorBotones />}
      {pestana === 'farmacia' && <DatosFarmacia />}
      {pestana === 'usuarios' && <Usuarios />}
    </>
  )
}

// ======================= Editor de botones =======================
const BOTON_VACIO = { etiqueta: '', icono: '🔹', tipo: 'ruta', destino: '/', color: '', ubicacion: 'ambos', roles: [], orden: 0, visible: true }
const ROLES = ['admin', 'cajero', 'bodega']

function EditorBotones() {
  const { botones, recargarBotones } = useApp()
  const avisar = useAviso()
  const [edit, setEdit] = useState(null)
  const [lista, setLista] = useState(botones)
  useEffect(() => setLista(botones), [botones])

  const mover = async (i, dir) => {
    const nueva = [...lista]
    const j = i + dir
    if (j < 0 || j >= nueva.length) return
    ;[nueva[i], nueva[j]] = [nueva[j], nueva[i]]
    setLista(nueva)
    try { await api.put('/botones/orden', nueva.map((b) => b.id)); recargarBotones() } catch (e) { avisar(e.message, 'error') }
  }
  const alternar = async (b) => {
    try { await api.put(`/botones/${b.id}`, { ...b, visible: !b.visible }); recargarBotones() } catch (e) { avisar(e.message, 'error') }
  }
  const borrar = async (b) => {
    if (!confirm(`¿Eliminar el botón "${b.etiqueta}"?`)) return
    try { await api.del(`/botones/${b.id}`); recargarBotones(); avisar('Botón eliminado') } catch (e) { avisar(e.message, 'error') }
  }

  return (
    <>
      <p className="tenue">Estos botones aparecen en el menú lateral y/o en la pantalla de inicio. Puede agregar botones que abran
        pantallas de la app o enlaces externos (WhatsApp, formularios, páginas web).</p>
      <div className="filtros"><button className="btn" onClick={() => setEdit(BOTON_VACIO)}>+ Nuevo botón</button></div>
      <div className="tarjeta sin-padding">
        <table className="tabla">
          <thead><tr><th>Orden</th><th>Botón</th><th>Abre</th><th>Dónde</th><th>Quién lo ve</th><th></th></tr></thead>
          <tbody>{lista.map((b, i) => (
            <tr key={b.id} className={!b.visible ? 'tenue' : ''}>
              <td className="nowrap">
                <button className="btn-icono" onClick={() => mover(i, -1)} disabled={i === 0}>▲</button>
                <button className="btn-icono" onClick={() => mover(i, 1)} disabled={i === lista.length - 1}>▼</button>
              </td>
              <td><span className="icono-lista" style={b.color ? { background: b.color } : undefined}>{b.icono}</span> {b.etiqueta}</td>
              <td className="peq">{b.tipo === 'enlace' ? '🔗 ' : ''}{b.destino}</td>
              <td className="peq">{{ inicio: 'Inicio', menu: 'Menú', ambos: 'Menú + Inicio' }[b.ubicacion]}</td>
              <td className="peq">{b.roles?.length ? b.roles.join(', ') : 'Todos'}</td>
              <td className="der nowrap">
                <button className="btn-icono" title={b.visible ? 'Ocultar' : 'Mostrar'} onClick={() => alternar(b)}>{b.visible ? '👁️' : '🚫'}</button>
                <button className="btn-icono" title="Editar" onClick={() => setEdit(b)}>✏️</button>
                <button className="btn-icono" title="Eliminar" onClick={() => borrar(b)}>🗑️</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit && <FormBoton boton={edit} onCerrar={() => setEdit(null)} onGuardado={() => { setEdit(null); recargarBotones() }} />}
    </>
  )
}

function FormBoton({ boton, onCerrar, onGuardado }) {
  const avisar = useAviso()
  const [b, setB] = useState({ ...BOTON_VACIO, ...boton })
  const c = (k) => (e) => setB({ ...b, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const alternarRol = (r) => setB({ ...b, roles: b.roles.includes(r) ? b.roles.filter((x) => x !== r) : [...b.roles, r] })

  const guardar = async (e) => {
    e.preventDefault()
    try {
      b.id ? await api.put(`/botones/${b.id}`, b) : await api.post('/botones', b)
      avisar('Botón guardado'); onGuardado()
    } catch (e) { avisar(e.message, 'error') }
  }

  return (
    <Modal titulo={b.id ? 'Editar botón' : 'Nuevo botón'} onCerrar={onCerrar} ancho={640}>
      <form onSubmit={guardar}>
        <div className="vista-previa">
          <span className="tenue peq">Vista previa:</span>
          <BotonApp boton={{ ...b, etiqueta: b.etiqueta || 'Mi botón', tipo: 'ruta', destino: '#' }} clase="tile tile-previa" />
        </div>
        <div className="grilla">
          <Campo etiqueta="Texto del botón *" ancho={2}><input required value={b.etiqueta} onChange={c('etiqueta')} /></Campo>
          <Campo etiqueta="Ícono (emoji)"><input value={b.icono} onChange={c('icono')} maxLength={8} /></Campo>
        </div>
        <div className="iconos">{ICONOS.map((i) => <button type="button" key={i} className={b.icono === i ? 'activo' : ''} onClick={() => setB({ ...b, icono: i })}>{i}</button>)}</div>
        <div className="grilla">
          <Campo etiqueta="Tipo">
            <select value={b.tipo} onChange={(e) => setB({ ...b, tipo: e.target.value, destino: e.target.value === 'ruta' ? '/' : 'https://' })}>
              <option value="ruta">Pantalla de la app</option>
              <option value="enlace">Enlace externo</option>
            </select>
          </Campo>
          {b.tipo === 'ruta' ? (
            <Campo etiqueta="Pantalla" ancho={2}>
              <select value={b.destino} onChange={c('destino')}>
                {PANTALLAS.map((p) => <option key={p.ruta} value={p.ruta}>{p.titulo} ({p.ruta})</option>)}
                {!PANTALLAS.some((p) => p.ruta === b.destino) && <option value={b.destino}>{b.destino}</option>}
              </select>
            </Campo>
          ) : (
            <Campo etiqueta="URL (ej. https://wa.me/50588888888)" ancho={2}><input required value={b.destino} onChange={c('destino')} /></Campo>
          )}
          <Campo etiqueta="Dónde aparece">
            <select value={b.ubicacion} onChange={c('ubicacion')}>
              <option value="ambos">Menú e Inicio</option>
              <option value="menu">Solo menú lateral</option>
              <option value="inicio">Solo pantalla de inicio</option>
            </select>
          </Campo>
          <Campo etiqueta="Color (opcional)">
            <div className="fila-campos">
              <input type="color" value={b.color || '#0E7C66'} onChange={c('color')} />
              {b.color && <button type="button" className="btn btn-sec btn-peq" onClick={() => setB({ ...b, color: '' })}>Quitar</button>}
            </div>
          </Campo>
          <div className="campo"><span>Quién lo ve</span>
            <div className="checks">
              {ROLES.map((r) => <label key={r} className="check"><input type="checkbox" checked={b.roles.includes(r)} onChange={() => alternarRol(r)} /> {r}</label>)}
            </div>
            <small className="tenue">Sin marcar = todos</small>
          </div>
        </div>
        <label className="check"><input type="checkbox" checked={b.visible} onChange={c('visible')} /> Visible</label>
        <div className="acciones"><button type="button" className="btn btn-sec" onClick={onCerrar}>Cancelar</button><button className="btn">Guardar botón</button></div>
      </form>
    </Modal>
  )
}

// ======================= Datos de la farmacia =======================
function DatosFarmacia() {
  const { recargarAjustes } = useApp()
  const avisar = useAviso()
  const { datos, setDatos } = useCarga(() => api.get('/ajustes'))
  if (!datos) return null
  const c = (k) => (e) => {
    setDatos({ ...datos, [k]: e.target.value })
    if (k === 'color_primario') document.documentElement.style.setProperty('--primario', e.target.value)
  }
  const guardar = async (e) => {
    e.preventDefault()
    try {
      setDatos(await api.put('/ajustes', { ...datos, dias_alerta_vencimiento: Number(datos.dias_alerta_vencimiento) }))
      recargarAjustes(); avisar('Datos guardados')
    } catch (e) { avisar(e.message, 'error') }
  }
  return (
    <form className="tarjeta grilla" onSubmit={guardar}>
      <Campo etiqueta="Nombre de la farmacia *" ancho={2}><input required value={datos.nombre_farmacia} onChange={c('nombre_farmacia')} /></Campo>
      <Campo etiqueta="RUC"><input value={datos.ruc} onChange={c('ruc')} /></Campo>
      <Campo etiqueta="Dirección" ancho={2}><input value={datos.direccion} onChange={c('direccion')} /></Campo>
      <Campo etiqueta="Teléfono"><input value={datos.telefono} onChange={c('telefono')} /></Campo>
      <Campo etiqueta="Moneda"><input value={datos.moneda} onChange={c('moneda')} /></Campo>
      <Campo etiqueta="Color principal"><input type="color" value={datos.color_primario} onChange={c('color_primario')} /></Campo>
      <Campo etiqueta="Alerta de vencimiento (días)"><input type="number" min="1" value={datos.dias_alerta_vencimiento} onChange={c('dias_alerta_vencimiento')} /></Campo>
      <Campo etiqueta="URL del logo (imagen)" ancho={3}><input placeholder="https://…/logo.png" value={datos.logo_url} onChange={c('logo_url')} /></Campo>
      <Campo etiqueta="Mensaje al pie del recibo" ancho={3}><input value={datos.pie_recibo} onChange={c('pie_recibo')} /></Campo>
      <div className="acciones" style={{ gridColumn: '1 / -1' }}><button className="btn">Guardar</button></div>
    </form>
  )
}

// ============================ Usuarios ============================
function Usuarios() {
  const { usuario } = useApp()
  const avisar = useAviso()
  const { datos, recargar } = useCarga(() => api.get('/usuarios'))
  const guardar = async (u, cambios) => {
    try { await api.put(`/usuarios/${u.id}`, { nombre: u.nombre, rol: u.rol, activo: u.activo, ...cambios }); recargar(); avisar('Usuario actualizado') }
    catch (e) { avisar(e.message, 'error') }
  }
  return (
    <>
      <p className="tenue">Los usuarios nuevos se registran desde la pantalla de inicio de sesión y entran como <strong>cajero</strong>. Aquí les cambia el rol:
        <br />• <strong>admin</strong>: todo · <strong>cajero</strong>: ventas y clientes · <strong>bodega</strong>: inventario, compras y proveedores.</p>
      <div className="tarjeta sin-padding">
        <table className="tabla">
          <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Activo</th></tr></thead>
          <tbody>{(datos || []).map((u) => (
            <tr key={u.id}>
              <td><input defaultValue={u.nombre} onBlur={(e) => e.target.value !== u.nombre && guardar(u, { nombre: e.target.value })} /></td>
              <td>{u.email}</td>
              <td>
                <select value={u.rol} disabled={u.id === usuario.id} onChange={(e) => guardar(u, { rol: e.target.value })}>
                  {ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </td>
              <td><input type="checkbox" checked={u.activo} disabled={u.id === usuario.id} onChange={(e) => guardar(u, { activo: e.target.checked })} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  )
}
