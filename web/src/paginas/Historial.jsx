import { useState } from 'react'
import { api } from '../lib/api.js'
import { dinero, fechaHora, hoyISO } from '../lib/formato.js'
import { useApp } from '../lib/contexto.js'
import { Campo, Cargando, MensajeError, Modal, useAviso, useCarga } from '../componentes/ui.jsx'
import Recibo from '../componentes/Recibo.jsx'

export default function Historial() {
  const { usuario } = useApp()
  const avisar = useAviso()
  const [desde, setDesde] = useState(hoyISO())
  const [hasta, setHasta] = useState(hoyISO())
  const [venta, setVenta] = useState(null)
  const { datos, error, cargando, recargar } = useCarga(() => api.get(`/ventas?desde=${desde}&hasta=${hasta}`), [desde, hasta])

  const completadas = (datos || []).filter((v) => v.estado === 'completada')
  const total = completadas.reduce((s, v) => s + Number(v.total), 0)

  const abrir = async (id) => setVenta(await api.get(`/ventas/${id}`))
  const anular = async () => {
    if (!confirm(`¿Anular la venta #${venta.numero}? El stock regresará al inventario.`)) return
    try { setVenta(await api.post(`/ventas/${venta.id}/anular`)); recargar(); avisar('Venta anulada') }
    catch (e) { avisar(e.message, 'error') }
  }

  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
        <Campo etiqueta="Hasta"><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
        <div className="kpi kpi-mini"><span>{completadas.length} ventas</span><strong>{dinero(total)}</strong></div>
      </div>
      <MensajeError msg={error} />
      {cargando ? <Cargando /> : (
        <div className="tarjeta sin-padding">
          <table className="tabla tabla-click">
            <thead><tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Pago</th><th>Cajero</th><th className="der">Total</th></tr></thead>
            <tbody>
              {datos.map((v) => (
                <tr key={v.id} onClick={() => abrir(v.id)} className={v.estado === 'anulada' ? 'tachado' : ''}>
                  <td>{v.numero}</td><td>{fechaHora(v.fecha)}</td><td>{v.cliente || '—'}</td>
                  <td>{v.metodo_pago}</td><td>{v.cajero}</td><td className="der">{dinero(v.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!datos.length && <div className="vacio">No hay ventas en este rango</div>}
        </div>
      )}
      {venta && (
        <Modal titulo={`Venta #${venta.numero}`} onCerrar={() => setVenta(null)} ancho={420}>
          <Recibo venta={venta} />
          <div className="acciones">
            {usuario.rol === 'admin' && venta.estado === 'completada' && <button className="btn btn-peligro" onClick={anular}>Anular</button>}
            <button className="btn" onClick={() => window.print()}>🖨️ Imprimir</button>
          </div>
        </Modal>
      )}
    </>
  )
}
