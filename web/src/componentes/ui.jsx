// Componentes pequeños reutilizables
import { createContext, useContext, useEffect, useState, useCallback } from 'react'

/** Ventana emergente */
export function Modal({ titulo, onCerrar, children, ancho = 560 }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onCerrar])
  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal" style={{ maxWidth: ancho }}>
        <div className="modal-cabecera">
          <h3>{titulo}</h3>
          <button className="btn-icono" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="modal-cuerpo">{children}</div>
      </div>
    </div>
  )
}

/** Campo de formulario con etiqueta */
export function Campo({ etiqueta, children, ancho }) {
  return (
    <label className="campo" style={ancho ? { gridColumn: `span ${ancho}` } : undefined}>
      <span>{etiqueta}</span>
      {children}
    </label>
  )
}

/** Hook para cargar datos de la API */
export function useCarga(fn, deps = []) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recargar = useCallback(async () => {
    setCargando(true); setError('')
    try { setDatos(await fn()) } catch (e) { setError(e.message) }
    setCargando(false)
  }, deps)
  useEffect(() => { recargar() }, [recargar])
  return { datos, error, cargando, recargar, setDatos }
}

/** Avisos (toasts) */
const AvisoCtx = createContext(() => {})
export const useAviso = () => useContext(AvisoCtx)
export function ProveedorAvisos({ children }) {
  const [lista, setLista] = useState([])
  const avisar = useCallback((texto, tipo = 'ok') => {
    const id = Math.random()
    setLista((l) => [...l, { id, texto, tipo }])
    setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), 3500)
  }, [])
  return (
    <AvisoCtx.Provider value={avisar}>
      {children}
      <div className="avisos">
        {lista.map((a) => <div key={a.id} className={`aviso aviso-${a.tipo}`}>{a.texto}</div>)}
      </div>
    </AvisoCtx.Provider>
  )
}

export const Cargando = () => <div className="vacio">Cargando…</div>
export const MensajeError = ({ msg }) => msg ? <div className="alerta-error">⚠️ {msg}</div> : null
