import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { dinero } from '../lib/formato.js'
import { useApp } from '../lib/contexto.js'
import { useCarga } from '../componentes/ui.jsx'
import BotonApp from '../componentes/BotonApp.jsx'

export default function Inicio() {
  const { usuario, botones } = useApp()
  const { datos: r } = useCarga(() => api.get('/reportes/resumen'))
  const tarjetas = botones.filter((b) => b.visible !== false && b.ubicacion !== 'menu')

  return (
    <>
      <p className="saludo">Hola, <strong>{usuario.nombre || usuario.email}</strong> 👋</p>

      {r && (
        <div className="kpis">
          <div className="kpi"><span>Ventas de hoy</span><strong>{dinero(r.ventas_hoy)}</strong><small>{r.num_ventas_hoy} ventas</small></div>
          <div className="kpi"><span>Ventas del mes</span><strong>{dinero(r.ventas_mes)}</strong></div>
          <Link to="/alertas" className={`kpi ${r.por_vencer ? 'kpi-alerta' : ''}`}><span>Lotes por vencer</span><strong>{r.por_vencer}</strong><small>ver detalle →</small></Link>
          <Link to="/alertas" className={`kpi ${r.stock_bajo ? 'kpi-alerta' : ''}`}><span>Stock bajo</span><strong>{r.stock_bajo}</strong><small>de {r.productos} productos</small></Link>
        </div>
      )}

      <div className="tiles">
        {tarjetas.map((b) => <BotonApp key={b.id} boton={b} clase="tile" />)}
      </div>

      {r?.mas_vendidos?.length > 0 && (
        <div className="tarjeta">
          <h3>Más vendidos del mes</h3>
          <table className="tabla">
            <tbody>
              {r.mas_vendidos.map((m) => <tr key={m.nombre}><td>{m.nombre}</td><td className="der">{m.unidades} u.</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
