//! Compras: cada línea crea un lote nuevo con su vencimiento.

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::Value;
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/compras", get(listar).post(crear))
        .route("/compras/{id}", get(obtener))
}

async fn listar(State(s): State<AppState>, u: Usuario) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    let v: Value = sqlx::query_scalar(&lista_json(
        "select c.*, pr.nombre as proveedor,
                (select count(*) from compra_detalle d where d.compra_id = c.id) as lineas
         from compras c left join proveedores pr on pr.id = c.proveedor_id
         order by c.fecha desc, c.creado_en desc limit 300",
    ))
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn obtener(State(s): State<AppState>, u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "select c.*, pr.nombre as proveedor,
                (select coalesce(json_agg(x), '[]'::json) from (
                    select d.*, p.nombre, p.presentacion, l.numero_lote, l.fecha_vencimiento
                    from compra_detalle d
                    join productos p on p.id = d.producto_id
                    left join lotes l on l.id = d.lote_id
                    where d.compra_id = c.id) x) as detalle
         from compras c left join proveedores pr on pr.id = c.proveedor_id
         where c.id = $1",
    ))
    .bind(id)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Compra no encontrada".into()))
}

#[derive(Deserialize)]
struct LineaCompra {
    producto_id: Uuid,
    cantidad: i32,
    costo_unitario: Decimal,
    #[serde(default)]
    numero_lote: String,
    fecha_vencimiento: Option<NaiveDate>,
    /// Si viene, actualiza el precio de venta del producto
    precio_venta: Option<Decimal>,
}

#[derive(Deserialize)]
struct NuevaCompra {
    proveedor_id: Option<Uuid>,
    #[serde(default)]
    numero_factura: String,
    fecha: Option<NaiveDate>,
    #[serde(default)]
    notas: String,
    lineas: Vec<LineaCompra>,
}

async fn crear(State(s): State<AppState>, u: Usuario, Json(c): Json<NuevaCompra>) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    if c.lineas.is_empty() {
        return Err(AppError::Solicitud("La compra no tiene productos".into()));
    }
    if c.lineas.iter().any(|l| l.cantidad <= 0) {
        return Err(AppError::Solicitud("Todas las cantidades deben ser mayores que cero".into()));
    }
    let total: Decimal = c.lineas.iter().map(|l| l.costo_unitario * Decimal::from(l.cantidad)).sum();

    let mut tx = s.db.begin().await?;
    let compra_id: Uuid = sqlx::query_scalar(
        "insert into compras (proveedor_id, numero_factura, fecha, total, notas, creado_por)
         values ($1, $2, coalesce($3, current_date), $4, $5, $6) returning id",
    )
    .bind(c.proveedor_id)
    .bind(c.numero_factura)
    .bind(c.fecha)
    .bind(total.round_dp(2))
    .bind(c.notas)
    .bind(u.id)
    .fetch_one(&mut *tx)
    .await?;

    for l in &c.lineas {
        let lote_id: Uuid = sqlx::query_scalar(
            "insert into lotes (producto_id, numero_lote, fecha_vencimiento, cantidad, costo_unitario)
             values ($1,$2,$3,$4,$5) returning id",
        )
        .bind(l.producto_id)
        .bind(&l.numero_lote)
        .bind(l.fecha_vencimiento)
        .bind(l.cantidad)
        .bind(l.costo_unitario)
        .fetch_one(&mut *tx)
        .await?;

        sqlx::query(
            "insert into compra_detalle (compra_id, producto_id, lote_id, cantidad, costo_unitario)
             values ($1,$2,$3,$4,$5)",
        )
        .bind(compra_id)
        .bind(l.producto_id)
        .bind(lote_id)
        .bind(l.cantidad)
        .bind(l.costo_unitario)
        .execute(&mut *tx)
        .await?;

        // El costo del producto queda con el de la última compra
        sqlx::query("update productos set costo = $2, precio_venta = coalesce($3, precio_venta) where id = $1")
            .bind(l.producto_id)
            .bind(l.costo_unitario)
            .bind(l.precio_venta)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    obtener(State(s), u, Path(compra_id)).await
}
