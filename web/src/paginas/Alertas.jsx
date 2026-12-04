import { useState } from 'react'
import { api } from '../lib/api.js'
import { fecha } from '../lib/formato.js'
import { Campo, Cargando, MensajeError, useCarga } from '../componentes/ui.jsx'

export default function Alertas() {
  const [dias, setDias] = useState('')
  const { datos, error, cargando } = useCarga(() => api.get(`/alertas${dias ? `?dias=${dias}` : ''}`), [dias])

  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Mostrar lotes que vencen en los próximos">
          <select value={dias} onChange={(e) => setDias(e.target.value)}>
            <option value="">Según configuración</option>
            {[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} días</option>)}
          </select>
        </Campo>
      </div>
      <MensajeError msg={error} />
      {cargando && !datos ? <Cargando /> : datos && (
        <div className="dos-columnas">
          <div className="tarjeta sin-padding">
            <h3 className="titulo-tarjeta">⏰ Por vencer / vencidos ({datos.por_vencer.length})</h3>
            <table className="tabla">
              <thead><tr><th>Producto</th><th>Lote</th><th>Vence</th><th className="der">Cant.</th></tr></thead>
              <tbody>
                {datos.por_vencer.map((l) => (
                  <tr key={l.id} className={l.dias_restantes < 0 ? 'fila-roja' : l.dias_restantes <= 30 ? 'fila-amarilla' : ''}>
                    <td>{l.nombre}<div className="tenue peq">{l.presentacion}</div></td>
                    <td>{l.numero_lote || '—'}</td>
                    <td>{fecha(l.fecha_vencimiento)}<div className="peq">{l.dias_restantes < 0 ? `vencido hace ${-l.dias_restantes} d` : `en ${l.dias_restantes} d`}</div></td>
                    <td className="der">{l.cantidad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!datos.por_vencer.length && <div className="vacio">Sin lotes por vencer en {datos.dias} días ✅</div>}
          </div>
          <div className="tarjeta sin-padding">
            <h3 className="titulo-tarjeta">📉 Stock bajo ({datos.stock_bajo.length})</h3>
            <table className="tabla">
              <thead><tr><th>Producto</th><th className="der">Stock</th><th className="der">Mínimo</th></tr></thead>
              <tbody>
                {datos.stock_bajo.map((p) => (
                  <tr key={p.id}><td>{p.nombre}<div className="tenue peq">{p.presentacion}</div></td><td className="der rojo">{p.stock}</td><td className="der">{p.stock_minimo}</td></tr>
                ))}
              </tbody>
            </table>
            {!datos.stock_bajo.length && <div className="vacio">Todo el stock está sobre el mínimo ✅</div>}
          </div>
        </div>
      )}
    </>
  )
}
