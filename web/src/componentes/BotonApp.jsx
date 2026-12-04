import { NavLink, useNavigate } from 'react-router-dom'

/** Un botón configurable: abre una pantalla interna o un enlace externo */
export default function BotonApp({ boton: b, clase }) {
  const navegar = useNavigate()
  const estilo = b.color ? { '--color-boton': b.color } : undefined
  if (b.tipo === 'enlace') {
    return (
      <a className={clase} style={estilo} href={b.destino} target="_blank" rel="noreferrer">
        <span className="icono">{b.icono}</span><span>{b.etiqueta}</span>
      </a>
    )
  }
  if (clase === 'menu-item') {
    return (
      <NavLink end className={clase} style={estilo} to={b.destino}>
        <span className="icono">{b.icono}</span><span>{b.etiqueta}</span>
      </NavLink>
    )
  }
  return (
    <button type="button" className={clase} style={estilo} onClick={() => navegar(b.destino)}>
      <span className="icono">{b.icono}</span><span>{b.etiqueta}</span>
    </button>
  )
}
