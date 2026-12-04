import { useApp } from '../lib/contexto.js'
import { dinero, fechaHora } from '../lib/formato.js'

/** Recibo de venta (formato ticket de 80 mm). Se imprime con window.print() */
export default function Recibo({ venta: v }) {
  const { ajustes } = useApp()
  return (
    <div className="recibo imprimible">
      <div className="centro">
        <strong>{ajustes.nombre_farmacia}</strong>
        {ajustes.ruc && <div>RUC: {ajustes.ruc}</div>}
        {ajustes.direccion && <div>{ajustes.direccion}</div>}
        {ajustes.telefono && <div>Tel: {ajustes.telefono}</div>}
      </div>
      <hr />
      <div>Recibo #{v.numero} {v.estado === 'anulada' && <strong>(ANULADO)</strong>}</div>
      <div>{fechaHora(v.fecha)}</div>
      {v.cliente && <div>Cliente: {v.cliente}</div>}
      <div>Atendió: {v.cajero}</div>
      <hr />
      <table>
        <tbody>
          {v.detalle.map((d, i) => (
            <tr key={i}>
              <td>{d.cantidad} × {d.nombre_producto}<br /><small>{dinero(d.precio_unitario)}</small></td>
              <td className="der">{dinero(d.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <div className="fila"><span>Subtotal</span><span>{dinero(v.subtotal)}</span></div>
      {Number(v.descuento) > 0 && <div className="fila"><span>Descuento</span><span>-{dinero(v.descuento)}</span></div>}
      <div className="fila total"><span>TOTAL</span><span>{dinero(v.total)}</span></div>
      <div className="fila"><span>Pago ({v.metodo_pago})</span><span>{dinero(v.pago_con)}</span></div>
      {Number(v.cambio) > 0 && <div className="fila"><span>Cambio</span><span>{dinero(v.cambio)}</span></div>}
      <hr />
      <div className="centro peq">{ajustes.pie_recibo}</div>
    </div>
  )
}
