import { useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { api, supabase } from './lib/api.js'
import { fijarMoneda } from './lib/formato.js'
import { PANTALLAS, BOTONES_RESPALDO } from './config/pantallas.js'
import Login from './paginas/Login.jsx'
import BotonApp from './componentes/BotonApp.jsx'
import { AppCtx, useApp } from './lib/contexto.js'

export default function App() {
  const [sesion, setSesion] = useState(undefined) // undefined = verificando
  const [usuario, setUsuario] = useState(null)
  const [ajustes, setAjustes] = useState({})
  const [botones, setBotones] = useState([])
  const [errorConexion, setErrorConexion] = useState('')

  // Ajustes públicos (nombre, color, logo) para la pantalla de login
  useEffect(() => {
    api.get('/publico/config').then(aplicarAjustes).catch(() => {})
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const aplicarAjustes = (a) => {
    setAjustes((prev) => ({ ...prev, ...a }))
    if (a.color_primario) document.documentElement.style.setProperty('--primario', a.color_primario)
    if (a.nombre_farmacia) document.title = a.nombre_farmacia
    fijarMoneda(a.moneda)
  }

  const recargarBotones = useCallback(async () => {
    try { setBotones(await api.get('/botones')) } catch { setBotones(BOTONES_RESPALDO) }
  }, [])

  const recargarAjustes = useCallback(async () => {
    try { aplicarAjustes(await api.get('/ajustes')) } catch { /* sin conexión */ }
  }, [])

  // Al iniciar sesión: cargar perfil, ajustes y botones
  useEffect(() => {
    if (!sesion) { setUsuario(null); return }
    api.get('/yo')
      .then((u) => { setUsuario(u); setErrorConexion(''); recargarBotones(); recargarAjustes() })
      .catch((e) => setErrorConexion(e.message))
  }, [sesion?.access_token ? sesion.user.id : null]) // eslint-disable-line

  if (sesion === undefined) return <div className="pantalla-centro">Cargando…</div>
  if (!sesion) return <Login ajustes={ajustes} />
  if (!usuario) {
    return (
      <div className="pantalla-centro">
        {errorConexion ? (
          <div className="tarjeta" style={{ maxWidth: 460 }}>
            <h3>No se pudo conectar con la API</h3>
            <p className="tenue">{errorConexion}</p>
            <p className="tenue">Revise <code>apiUrl</code> en <code>config.js</code> y que la API esté en línea.</p>
            <button className="btn" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
          </div>
        ) : 'Cargando perfil…'}
      </div>
    )
  }

  return (
    <AppCtx.Provider value={{ usuario, ajustes, botones, recargarBotones, recargarAjustes }}>
      <Marco>
        <Routes>
          {PANTALLAS.filter((p) => !p.soloAdmin || usuario.rol === 'admin').map((p) => (
            <Route key={p.ruta} path={p.ruta} element={<p.componente />} />
          ))}
          <Route path="*" element={<div className="vacio">Pantalla no encontrada. Revise el destino del botón.</div>} />
        </Routes>
      </Marco>
    </AppCtx.Provider>
  )
}

/** Barra superior + menú lateral (los botones del menú vienen de la base de datos) */
function Marco({ children }) {
  const { usuario, ajustes, botones } = useApp()
  const [abierto, setAbierto] = useState(false)
  const loc = useLocation()
  useEffect(() => setAbierto(false), [loc.pathname])
  const titulo = PANTALLAS.find((p) => p.ruta === loc.pathname)?.titulo || ''
  const delMenu = botones.filter((b) => b.visible !== false && b.ubicacion !== 'inicio')

  return (
    <div className="marco">
      <aside className={`menu ${abierto ? 'abierto' : ''}`}>
        <div className="menu-marca">
          {ajustes.logo_url ? <img src={ajustes.logo_url} alt="" /> : <span className="logo-emoji">💊</span>}
          <strong>{ajustes.nombre_farmacia || 'Farmacia'}</strong>
        </div>
        <nav>
          {delMenu.map((b) => <BotonApp key={b.id} boton={b} clase="menu-item" />)}
        </nav>
        <div className="menu-pie">
          <div><strong>{usuario.nombre || usuario.email}</strong></div>
          <div className="tenue">{usuario.rol}</div>
          <button className="btn btn-sec btn-peq" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
        </div>
      </aside>
      {abierto && <div className="menu-sombra" onClick={() => setAbierto(false)} />}
      <main className="contenido">
        <header className="barra">
          <button className="btn-icono solo-movil" onClick={() => setAbierto(true)} aria-label="Menú">☰</button>
          <h1>{titulo}</h1>
        </header>
        <div className="pagina">{children}</div>
      </main>
    </div>
  )
}
