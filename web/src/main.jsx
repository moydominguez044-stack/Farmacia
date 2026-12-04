import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { ProveedorAvisos } from './componentes/ui.jsx'
import './estilos.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* HashRouter: las rutas funcionan en GitHub Pages sin configuración extra */}
    <HashRouter>
      <ProveedorAvisos>
        <App />
      </ProveedorAvisos>
    </HashRouter>
  </StrictMode>,
)
