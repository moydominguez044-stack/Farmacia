import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { ProveedorAvisos } from './componentes/ui.jsx'
import { iniciarConexion } from './lib/api.js'
import './estilos.css'

const raiz = createRoot(document.getElementById('root'))
const mensaje = (texto) => raiz.render(<div className="pantalla-centro">{texto}</div>)

// El servidor gratuito puede tardar ~1 minuto en despertar: reintentamos
async function arrancar(intento = 1) {
  mensaje(intento === 1 ? 'Conectando con el servidor…' : `Despertando el servidor… (intento ${intento})`)
  try {
    await iniciarConexion()
  } catch (e) {
    if (intento < 8) return setTimeout(() => arrancar(intento + 1), 8000)
    return mensaje(`No se pudo conectar con la API: ${e.message}. Revise apiUrl en config.js.`)
  }
  raiz.render(
    <StrictMode>
      {/* HashRouter: las rutas funcionan en GitHub Pages sin configuración extra */}
      <HashRouter>
        <ProveedorAvisos>
          <App />
        </ProveedorAvisos>
      </HashRouter>
    </StrictMode>,
  )
}
arrancar()
