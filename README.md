# 💊 Farmacia

Sistema para farmacia: **punto de venta, inventario por lotes con vencimientos, compras y proveedores, clientes y recetas**, con un **panel de configuración** para editar botones, colores y datos de la farmacia desde la propia app.

| Parte | Tecnología | Carpeta |
|---|---|---|
| Base de datos y usuarios | Supabase (PostgreSQL + Auth) | `supabase/` |
| API | Rust — Axum + sqlx | `api/` |
| App web | React + Vite (HTML/JS editable) | `web/` |

```
Navegador (React)  ──login──▶  Supabase Auth
       │ token
       ▼
API en Rust  ──SQL──▶  PostgreSQL de Supabase
```

## Módulos

- **Nueva venta**: búsqueda por nombre/genérico, lector de código de barras (Enter), carrito, descuento, efectivo/tarjeta/transferencia, cambio, recibo de 80 mm para imprimir. Los productos con receta piden elegir una receta del cliente o confirmar que se vio la receta física.
- **Inventario**: productos, precio, costo, stock mínimo y **lotes con fecha de vencimiento**. Las ventas descuentan primero lo que vence primero (FEFO) y **nunca venden lotes vencidos**.
- **Vencimientos y stock bajo**: lotes vencidos o por vencer y productos bajo el mínimo.
- **Compras y proveedores**: cada línea de la factura crea un lote y actualiza costo y precio.
- **Clientes y recetas**: ficha del cliente, recetas médicas e historial de compras.
- **Historial de ventas**: filtro por fechas, reimpresión y anulación (devuelve el stock).
- **Configuración** (solo admin): botones, datos de la farmacia y usuarios/roles.

Roles: **admin** (todo) · **cajero** (ventas y clientes) · **bodega** (inventario, compras, proveedores). El **primer usuario que se registra queda como admin**.

---

## Puesta en marcha

### 1. Supabase
1. Cree un proyecto en [supabase.com](https://supabase.com).
2. **SQL Editor → New query**, pegue todo `supabase/schema.sql` y presione **Run**.
3. Anote de **Project Settings → API**: la *Project URL* y la clave *anon / publishable*.
4. Anote de **Connect → Session pooler** la cadena de conexión (ponga su contraseña de la base).
5. Opcional: en **Authentication → Sign In / Providers → Email** puede desactivar *Confirm email* para que los usuarios entren sin confirmar el correo.

### 2. API en Rust (local)
```bash
cd api
cp .env.example .env     # complete DATABASE_URL, SUPABASE_URL y SUPABASE_ANON_KEY
cargo run                # http://localhost:8080/api/salud
```

### 3. App web (local)
Edite `web/public/config.js` con su URL de Supabase, la clave anon y la URL de la API. Luego:
```bash
cd web
npm install
npm run dev              # http://localhost:5173
```

### 4. Publicar
- **API** → [Render](https://render.com): *New → Blueprint* y elija este repositorio (usa `render.yaml` y `api/Dockerfile`). Cargue las variables `DATABASE_URL`, `SUPABASE_URL` y `SUPABASE_ANON_KEY`. El plan gratuito se "duerme" tras 15 min sin uso; la primera petición tarda ~1 min en despertar.
- **App web** → GitHub Pages: en el repo, *Settings → Pages → Source: GitHub Actions*. Cada push a `main` publica `web/` en `https://moydominguez044-stack.github.io/Farmacia/`.
- Después de publicar la API, cambie `apiUrl` en `web/public/config.js` por la URL de Render y haga push.

---

## Cómo editar la app

### Desde la app (sin tocar código)
**Configuración → Botones**: crear, editar, ocultar, ordenar (▲▼) y borrar botones. Cada botón puede:
- abrir una **pantalla de la app** (`/ventas`, `/inventario`, …) o un **enlace externo** (WhatsApp `https://wa.me/505…`, un formulario, una web);
- salir en el **menú lateral**, en la **pantalla de inicio** o en ambos;
- verse solo para ciertos **roles**, con su ícono y color.

**Configuración → Datos de la farmacia**: nombre, RUC, dirección, teléfono, moneda, color principal, logo, días de alerta de vencimiento y mensaje del recibo.

### Desde el código (a mano)
| Quiero… | Archivo |
|---|---|
| Cambiar conexión (Supabase / API) | `web/public/config.js` |
| Agregar una pantalla nueva | crear `web/src/paginas/MiPantalla.jsx` y registrarla en `web/src/config/pantallas.js`; luego crear su botón en Configuración |
| Cambiar colores, tamaños, estilos | `web/src/estilos.css` |
| Íconos sugeridos del editor de botones | `ICONOS` en `web/src/config/pantallas.js` |
| Agregar endpoints a la API | crear archivo en `api/src/rutas/` y registrarlo en `api/src/rutas/mod.rs` |
| Cambiar tablas | `supabase/schema.sql` (y ejecutar el cambio en el SQL Editor) |

## Seguridad
- Las tablas tienen **RLS activado sin políticas**: la clave anon pública no puede leer ni escribir datos; todo pasa por la API, que valida el token con Supabase y el rol del usuario.
- Los precios de venta se toman de la base de datos, no del navegador.
- Nunca suba el archivo `api/.env` (ya está en `.gitignore`).
