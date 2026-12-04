// =====================================================================
//  PANTALLAS DE LA APP
//  Aquí se registra cada pantalla interna. Un botón de tipo "ruta" en
//  Configuración > Botones puede abrir cualquiera de estas rutas.
//
//  Para AGREGAR UNA PANTALLA NUEVA a mano:
//   1. Cree el archivo en src/paginas/MiPantalla.jsx
//   2. Impórtelo abajo y agréguelo a la lista PANTALLAS
//   3. En la app: Configuración > Botones > Nuevo botón, destino "/mi-ruta"
// =====================================================================
import Inicio from '../paginas/Inicio.jsx'
import Ventas from '../paginas/Ventas.jsx'
import Historial from '../paginas/Historial.jsx'
import Inventario from '../paginas/Inventario.jsx'
import Alertas from '../paginas/Alertas.jsx'
import Compras from '../paginas/Compras.jsx'
import Proveedores from '../paginas/Proveedores.jsx'
import Clientes from '../paginas/Clientes.jsx'
import Configuracion from '../paginas/Configuracion.jsx'

export const PANTALLAS = [
  { ruta: '/',              titulo: 'Inicio',              componente: Inicio },
  { ruta: '/ventas',        titulo: 'Nueva venta',         componente: Ventas },
  { ruta: '/historial',     titulo: 'Historial de ventas', componente: Historial },
  { ruta: '/inventario',    titulo: 'Inventario',          componente: Inventario },
  { ruta: '/alertas',       titulo: 'Vencimientos y stock bajo', componente: Alertas },
  { ruta: '/compras',       titulo: 'Compras',             componente: Compras },
  { ruta: '/proveedores',   titulo: 'Proveedores',         componente: Proveedores },
  { ruta: '/clientes',      titulo: 'Clientes y recetas',  componente: Clientes },
  { ruta: '/configuracion', titulo: 'Configuración',       componente: Configuracion, soloAdmin: true },
]

// Botones de respaldo: se usan solo si la API no responde con botones
export const BOTONES_RESPALDO = [
  { id: 'r1', etiqueta: 'Inicio',        icono: '🏠', tipo: 'ruta', destino: '/',              ubicacion: 'menu' },
  { id: 'r2', etiqueta: 'Nueva venta',   icono: '🛒', tipo: 'ruta', destino: '/ventas',        ubicacion: 'ambos' },
  { id: 'r3', etiqueta: 'Inventario',    icono: '💊', tipo: 'ruta', destino: '/inventario',    ubicacion: 'ambos' },
  { id: 'r4', etiqueta: 'Configuración', icono: '⚙️', tipo: 'ruta', destino: '/configuracion', ubicacion: 'ambos' },
]

// Íconos sugeridos en el editor de botones (puede agregar más)
export const ICONOS = ['🏠','🛒','🧾','💊','⏰','📦','🚚','👥','⚙️','📊','💬','📞','🩺','💉','🧴','🧪','📋','🏷️','💵','📅','🔔','⭐','🔗','🖨️']
