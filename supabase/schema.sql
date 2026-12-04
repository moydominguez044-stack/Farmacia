-- =====================================================================
--  FARMACIA — Esquema de base de datos (Supabase / PostgreSQL)
--  Ejecutar completo en: Supabase > SQL Editor > New query > Run
--  Es seguro volver a ejecutarlo (usa IF NOT EXISTS / ON CONFLICT).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Ajustes generales de la farmacia (una sola fila, id = 1)
-- Se editan desde la app: Configuración > Datos de la farmacia
-- ---------------------------------------------------------------------
create table if not exists ajustes (
  id              int primary key default 1 check (id = 1),
  nombre_farmacia text    not null default 'Mi Farmacia',
  ruc             text    not null default '',
  direccion       text    not null default '',
  telefono        text    not null default '',
  moneda          text    not null default 'C$',
  color_primario  text    not null default '#0E7C66',
  logo_url        text    not null default '',
  pie_recibo      text    not null default '¡Gracias por su compra! Su salud es lo primero.',
  dias_alerta_vencimiento int not null default 90
);
insert into ajustes (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Botones de la app (editables desde Configuración > Botones)
--   tipo:      'ruta'   -> abre una pantalla interna (ej. /ventas)
--              'enlace' -> abre una URL externa (ej. https://wa.me/505...)
--   ubicacion: 'inicio' -> tarjeta en la pantalla de inicio
--              'menu'   -> botón en el menú lateral
--              'ambos'
--   roles:     quién lo ve ('admin','cajero','bodega'); vacío = todos
-- ---------------------------------------------------------------------
create table if not exists botones (
  id         uuid primary key default gen_random_uuid(),
  etiqueta   text    not null,
  icono      text    not null default '🔹',
  tipo       text    not null default 'ruta' check (tipo in ('ruta','enlace')),
  destino    text    not null,
  color      text    not null default '',
  ubicacion  text    not null default 'ambos' check (ubicacion in ('inicio','menu','ambos')),
  roles      text[]  not null default '{}',
  orden      int     not null default 0,
  visible    boolean not null default true,
  creado_en  timestamptz not null default now()
);

-- Botones iniciales (solo si la tabla está vacía)
insert into botones (etiqueta, icono, tipo, destino, ubicacion, roles, orden)
select * from (values
  ('Inicio',        '🏠', 'ruta', '/',            'menu',  '{}'::text[],                 1),
  ('Nueva venta',   '🛒', 'ruta', '/ventas',      'ambos', '{admin,cajero}'::text[],      2),
  ('Historial de ventas','🧾','ruta','/historial','ambos', '{admin,cajero}'::text[],      3),
  ('Inventario',    '💊', 'ruta', '/inventario',  'ambos', '{admin,bodega}'::text[],      4),
  ('Vencimientos',  '⏰', 'ruta', '/alertas',     'ambos', '{}'::text[],                 5),
  ('Compras',       '📦', 'ruta', '/compras',     'ambos', '{admin,bodega}'::text[],      6),
  ('Proveedores',   '🚚', 'ruta', '/proveedores', 'ambos', '{admin,bodega}'::text[],      7),
  ('Clientes y recetas','👥','ruta','/clientes',  'ambos', '{admin,cajero}'::text[],      8),
  ('Configuración', '⚙️', 'ruta', '/configuracion','ambos','{admin}'::text[],             99)
) as v(etiqueta, icono, tipo, destino, ubicacion, roles, orden)
where not exists (select 1 from botones);

-- ---------------------------------------------------------------------
-- Perfiles de usuario (rol). El primer usuario que se registre es admin.
-- ---------------------------------------------------------------------
create table if not exists perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  nombre    text not null default '',
  email     text not null default '',
  rol       text not null default 'cajero' check (rol in ('admin','cajero','bodega')),
  activo    boolean not null default true,
  creado_en timestamptz not null default now()
);

create or replace function public.crear_perfil_nuevo_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre, rol)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'nombre', split_part(coalesce(new.email,''), '@', 1)),
    case when exists (select 1 from public.perfiles) then 'cajero' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- ---------------------------------------------------------------------
-- Proveedores
-- ---------------------------------------------------------------------
create table if not exists proveedores (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  ruc       text not null default '',
  contacto  text not null default '',
  telefono  text not null default '',
  correo    text not null default '',
  direccion text not null default '',
  activo    boolean not null default true,
  creado_en timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Productos (medicamentos y otros)
-- ---------------------------------------------------------------------
create table if not exists productos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text unique,                 -- código de barras o interno
  nombre           text not null,               -- nombre comercial
  nombre_generico  text not null default '',    -- principio activo
  presentacion     text not null default '',    -- ej. Tabletas 500 mg x 10
  laboratorio      text not null default '',
  categoria        text not null default 'General',
  requiere_receta  boolean not null default false,
  precio_venta     numeric(12,2) not null default 0 check (precio_venta >= 0),
  costo            numeric(12,2) not null default 0 check (costo >= 0),
  stock_minimo     int not null default 0,
  activo           boolean not null default true,
  creado_en        timestamptz not null default now()
);
create index if not exists productos_nombre_idx on productos (lower(nombre));

-- ---------------------------------------------------------------------
-- Lotes: el stock real vive aquí (cada lote tiene su vencimiento)
-- ---------------------------------------------------------------------
create table if not exists lotes (
  id                uuid primary key default gen_random_uuid(),
  producto_id       uuid not null references productos(id) on delete cascade,
  numero_lote       text not null default '',
  fecha_vencimiento date,
  cantidad          int  not null default 0 check (cantidad >= 0),
  costo_unitario    numeric(12,2) not null default 0,
  creado_en         timestamptz not null default now()
);
create index if not exists lotes_producto_idx on lotes (producto_id, fecha_vencimiento);

-- ---------------------------------------------------------------------
-- Compras (entradas de mercadería)
-- ---------------------------------------------------------------------
create table if not exists compras (
  id             uuid primary key default gen_random_uuid(),
  proveedor_id   uuid references proveedores(id) on delete set null,
  numero_factura text not null default '',
  fecha          date not null default current_date,
  total          numeric(12,2) not null default 0,
  notas          text not null default '',
  creado_por     uuid,
  creado_en      timestamptz not null default now()
);

create table if not exists compra_detalle (
  id             uuid primary key default gen_random_uuid(),
  compra_id      uuid not null references compras(id) on delete cascade,
  producto_id    uuid not null references productos(id),
  lote_id        uuid references lotes(id) on delete set null,
  cantidad       int not null check (cantidad > 0),
  costo_unitario numeric(12,2) not null default 0
);

-- ---------------------------------------------------------------------
-- Clientes y recetas
-- ---------------------------------------------------------------------
create table if not exists clientes (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  cedula    text not null default '',
  telefono  text not null default '',
  correo    text not null default '',
  direccion text not null default '',
  notas     text not null default '',
  creado_en timestamptz not null default now()
);

create table if not exists recetas (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  medico     text not null default '',
  fecha      date not null default current_date,
  detalle    text not null default '',   -- medicamentos indicados
  notas      text not null default '',
  creado_en  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Ventas
-- ---------------------------------------------------------------------
create sequence if not exists ventas_numero_seq start 1;

create table if not exists ventas (
  id          uuid primary key default gen_random_uuid(),
  numero      bigint not null default nextval('ventas_numero_seq') unique,
  cliente_id  uuid references clientes(id) on delete set null,
  receta_id   uuid references recetas(id) on delete set null,
  fecha       timestamptz not null default now(),
  subtotal    numeric(12,2) not null default 0,
  descuento   numeric(12,2) not null default 0,
  total       numeric(12,2) not null default 0,
  metodo_pago text not null default 'efectivo' check (metodo_pago in ('efectivo','tarjeta','transferencia')),
  pago_con    numeric(12,2) not null default 0,
  cambio      numeric(12,2) not null default 0,
  estado      text not null default 'completada' check (estado in ('completada','anulada')),
  cajero_id   uuid,
  cajero      text not null default ''
);
create index if not exists ventas_fecha_idx on ventas (fecha desc);

create table if not exists venta_detalle (
  id              uuid primary key default gen_random_uuid(),
  venta_id        uuid not null references ventas(id) on delete cascade,
  producto_id     uuid not null references productos(id),
  lote_id         uuid references lotes(id) on delete set null,
  nombre_producto text not null default '',
  cantidad        int not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null,
  subtotal        numeric(12,2) not null
);

-- ---------------------------------------------------------------------
-- Vista de stock por producto
-- ---------------------------------------------------------------------
create or replace view v_productos_stock as
select p.*,
       coalesce(sum(l.cantidad) filter (where l.fecha_vencimiento is null or l.fecha_vencimiento >= current_date), 0)::int as stock,
       coalesce(sum(l.cantidad) filter (where l.fecha_vencimiento <  current_date), 0)::int as stock_vencido,
       min(l.fecha_vencimiento) filter (where l.cantidad > 0 and l.fecha_vencimiento >= current_date) as proximo_vencimiento
from productos p
left join lotes l on l.producto_id = p.id
group by p.id;

-- ---------------------------------------------------------------------
-- Seguridad: la app accede SOLO a través de la API en Rust (usuario
-- postgres). Se activa RLS sin políticas para que la clave pública
-- (anon) no pueda leer ni escribir las tablas directamente.
-- ---------------------------------------------------------------------
alter table ajustes        enable row level security;
alter table botones        enable row level security;
alter table perfiles       enable row level security;
alter table proveedores    enable row level security;
alter table productos      enable row level security;
alter table lotes          enable row level security;
alter table compras        enable row level security;
alter table compra_detalle enable row level security;
alter table clientes       enable row level security;
alter table recetas        enable row level security;
alter table ventas         enable row level security;
alter table venta_detalle  enable row level security;
alter view v_productos_stock set (security_invoker = true);
