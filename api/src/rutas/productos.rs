//! Inventario: productos, lotes y alertas de vencimiento / stock bajo.

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, Query, State},
    routing::{get, put},
    Json, Router,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/productos", get(listar).post(crear))
        .route("/productos/{id}", get(obtener).put(editar).delete(desactivar))
        .route("/productos/{id}/lotes", get(lotes_de_producto).post(agregar_lote))
        .route("/lotes/{id}", put(ajustar_lote))
        .route("/alertas", get(alertas))
}

#[derive(Deserialize)]
struct Filtro {
    q: Option<String>,
    #[serde(default)]
    incluir_inactivos: bool,
}

async fn listar(State(s): State<AppState>, _u: Usuario, Query(f): Query<Filtro>) -> Resultado<JsonValor> {
    let q = f.q.unwrap_or_default().trim().to_lowercase();
    let v: Value = sqlx::query_scalar(&lista_json(
        "select * from v_productos_stock
         where ($1 or activo)
           and ($2 = '' or lower(nombre) like '%' || $2 || '%'
                        or lower(nombre_generico) like '%' || $2 || '%'
                        or lower(coalesce(codigo,'')) = $2)
         order by nombre
         limit 500",
    ))
    .bind(f.incluir_inactivos)
    .bind(q)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn obtener(State(s): State<AppState>, _u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json("select * from v_productos_stock where id = $1"))
        .bind(id)
        .fetch_optional(&s.db)
        .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Producto no encontrado".into()))
}

#[derive(Deserialize)]
struct Producto {
    codigo: Option<String>,
    nombre: String,
    #[serde(default)]
    nombre_generico: String,
    #[serde(default)]
    presentacion: String,
    #[serde(default)]
    laboratorio: String,
    #[serde(default = "categoria_def")]
    categoria: String,
    #[serde(default)]
    requiere_receta: bool,
    precio_venta: Decimal,
    #[serde(default)]
    costo: Decimal,
    #[serde(default)]
    stock_minimo: i32,
    #[serde(default = "verdadero")]
    activo: bool,
}
fn categoria_def() -> String { "General".into() }
fn verdadero() -> bool { true }

impl Producto {
    fn limpiar(mut self) -> Resultado<Self> {
        if self.nombre.trim().is_empty() {
            return Err(AppError::Solicitud("El nombre del producto es obligatorio".into()));
        }
        self.codigo = self.codigo.map(|c| c.trim().to_string()).filter(|c| !c.is_empty());
        Ok(self)
    }
}

async fn crear(State(s): State<AppState>, u: Usuario, Json(p): Json<Producto>) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    let p = p.limpiar()?;
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into productos (codigo, nombre, nombre_generico, presentacion, laboratorio, categoria,
                                requiere_receta, precio_venta, costo, stock_minimo, activo)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *",
    ))
    .bind(p.codigo)
    .bind(p.nombre.trim())
    .bind(p.nombre_generico)
    .bind(p.presentacion)
    .bind(p.laboratorio)
    .bind(p.categoria)
    .bind(p.requiere_receta)
    .bind(p.precio_venta)
    .bind(p.costo)
    .bind(p.stock_minimo)
    .bind(p.activo)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn editar(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(p): Json<Producto>,
) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    let p = p.limpiar()?;
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update productos set codigo=$2, nombre=$3, nombre_generico=$4, presentacion=$5, laboratorio=$6,
                categoria=$7, requiere_receta=$8, precio_venta=$9, costo=$10, stock_minimo=$11, activo=$12
         where id = $1 returning *",
    ))
    .bind(id)
    .bind(p.codigo)
    .bind(p.nombre.trim())
    .bind(p.nombre_generico)
    .bind(p.presentacion)
    .bind(p.laboratorio)
    .bind(p.categoria)
    .bind(p.requiere_receta)
    .bind(p.precio_venta)
    .bind(p.costo)
    .bind(p.stock_minimo)
    .bind(p.activo)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Producto no encontrado".into()))
}

/// No se borra (tiene ventas asociadas): se marca como inactivo
async fn desactivar(State(s): State<AppState>, u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    sqlx::query("update productos set activo = false where id = $1").bind(id).execute(&s.db).await?;
    Ok(Json(json!({ "ok": true })))
}

// ------------------------------ Lotes ------------------------------

async fn lotes_de_producto(State(s): State<AppState>, _u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    let v: Value = sqlx::query_scalar(&lista_json(
        "select *, (fecha_vencimiento < current_date) as vencido from lotes
         where producto_id = $1 order by fecha_vencimiento nulls last, creado_en",
    ))
    .bind(id)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct NuevoLote {
    #[serde(default)]
    numero_lote: String,
    fecha_vencimiento: Option<NaiveDate>,
    cantidad: i32,
    #[serde(default)]
    costo_unitario: Decimal,
}

/// Entrada manual de stock (inventario inicial, donaciones, ajustes)
async fn agregar_lote(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(l): Json<NuevoLote>,
) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    if l.cantidad <= 0 {
        return Err(AppError::Solicitud("La cantidad debe ser mayor que cero".into()));
    }
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into lotes (producto_id, numero_lote, fecha_vencimiento, cantidad, costo_unitario)
         values ($1,$2,$3,$4,$5) returning *",
    ))
    .bind(id)
    .bind(l.numero_lote)
    .bind(l.fecha_vencimiento)
    .bind(l.cantidad)
    .bind(l.costo_unitario)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct AjusteLote {
    cantidad: i32,
    #[serde(default)]
    numero_lote: Option<String>,
    #[serde(default)]
    fecha_vencimiento: Option<NaiveDate>,
}

/// Corrige la cantidad de un lote (conteo físico, merma, vencidos retirados)
async fn ajustar_lote(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(a): Json<AjusteLote>,
) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    if a.cantidad < 0 {
        return Err(AppError::Solicitud("La cantidad no puede ser negativa".into()));
    }
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update lotes set cantidad = $2,
                numero_lote = coalesce($3, numero_lote),
                fecha_vencimiento = coalesce($4, fecha_vencimiento)
         where id = $1 returning *",
    ))
    .bind(id)
    .bind(a.cantidad)
    .bind(a.numero_lote)
    .bind(a.fecha_vencimiento)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Lote no encontrado".into()))
}

// ----------------------------- Alertas -----------------------------

#[derive(Deserialize)]
struct FiltroAlertas {
    dias: Option<i32>,
}

async fn alertas(State(s): State<AppState>, _u: Usuario, Query(f): Query<FiltroAlertas>) -> Resultado<JsonValor> {
    let dias: i32 = match f.dias {
        Some(d) => d,
        None => sqlx::query_scalar("select dias_alerta_vencimiento from ajustes where id = 1")
            .fetch_optional(&s.db)
            .await?
            .unwrap_or(90),
    };
    let por_vencer: Value = sqlx::query_scalar(&lista_json(
        "select l.id, l.numero_lote, l.fecha_vencimiento, l.cantidad,
                (l.fecha_vencimiento - current_date) as dias_restantes,
                p.id as producto_id, p.nombre, p.presentacion
         from lotes l join productos p on p.id = l.producto_id
         where l.cantidad > 0 and p.activo
           and l.fecha_vencimiento is not null
           and l.fecha_vencimiento <= current_date + $1::int
         order by l.fecha_vencimiento",
    ))
    .bind(dias)
    .fetch_one(&s.db)
    .await?;
    let stock_bajo: Value = sqlx::query_scalar(&lista_json(
        "select id, nombre, presentacion, stock, stock_minimo from v_productos_stock
         where activo and stock_minimo > 0 and stock <= stock_minimo
         order by stock, nombre",
    ))
    .fetch_one(&s.db)
    .await?;
    Ok(Json(json!({ "dias": dias, "por_vencer": por_vencer, "stock_bajo": stock_bajo })))
}
