//! Ventas (punto de venta). El stock se descuenta por lotes usando FEFO:
//! primero sale lo que vence primero. Los lotes vencidos no se venden.

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;
use serde_json::Value;
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/ventas", get(listar).post(crear))
        .route("/ventas/{id}", get(obtener))
        .route("/ventas/{id}/anular", post(anular))
}

#[derive(Deserialize)]
struct Filtro {
    desde: Option<NaiveDate>,
    hasta: Option<NaiveDate>,
}

async fn listar(State(s): State<AppState>, u: Usuario, Query(f): Query<Filtro>) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    let v: Value = sqlx::query_scalar(&lista_json(
        "select v.*, c.nombre as cliente,
                (select coalesce(sum(cantidad),0) from venta_detalle d where d.venta_id = v.id) as unidades
         from ventas v left join clientes c on c.id = v.cliente_id
         where ($1::date is null or (v.fecha at time zone 'America/Managua')::date >= $1)
           and ($2::date is null or (v.fecha at time zone 'America/Managua')::date <= $2)
         order by v.fecha desc limit 500",
    ))
    .bind(f.desde)
    .bind(f.hasta)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn obtener(State(s): State<AppState>, _u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "select v.*, c.nombre as cliente, c.cedula as cliente_cedula,
                (select coalesce(json_agg(x), '[]'::json) from (
                    select d.producto_id, d.nombre_producto, p.presentacion, d.precio_unitario,
                           sum(d.cantidad)::int as cantidad, sum(d.subtotal) as subtotal
                    from venta_detalle d join productos p on p.id = d.producto_id
                    where d.venta_id = v.id
                    group by d.producto_id, d.nombre_producto, p.presentacion, d.precio_unitario
                    order by d.nombre_producto) x) as detalle
         from ventas v left join clientes c on c.id = v.cliente_id
         where v.id = $1",
    ))
    .bind(id)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Venta no encontrada".into()))
}

#[derive(Deserialize)]
struct LineaVenta {
    producto_id: Uuid,
    cantidad: i32,
}

#[derive(Deserialize)]
struct NuevaVenta {
    cliente_id: Option<Uuid>,
    receta_id: Option<Uuid>,
    /// El cajero confirma que vio la receta física
    #[serde(default)]
    receta_verificada: bool,
    lineas: Vec<LineaVenta>,
    #[serde(default)]
    descuento: Decimal,
    #[serde(default = "metodo_def")]
    metodo_pago: String,
    #[serde(default)]
    pago_con: Decimal,
}
fn metodo_def() -> String { "efectivo".into() }

async fn crear(State(s): State<AppState>, u: Usuario, Json(v): Json<NuevaVenta>) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    if v.lineas.is_empty() {
        return Err(AppError::Solicitud("La venta no tiene productos".into()));
    }
    if v.lineas.iter().any(|l| l.cantidad <= 0) {
        return Err(AppError::Solicitud("Las cantidades deben ser mayores que cero".into()));
    }
    if v.descuento < Decimal::ZERO {
        return Err(AppError::Solicitud("El descuento no puede ser negativo".into()));
    }

    let mut tx = s.db.begin().await?;

    let venta_id: Uuid = sqlx::query_scalar(
        "insert into ventas (cliente_id, receta_id, metodo_pago, cajero_id, cajero)
         values ($1, $2, $3, $4, $5) returning id",
    )
    .bind(v.cliente_id)
    .bind(v.receta_id)
    .bind(&v.metodo_pago)
    .bind(u.id)
    .bind(if u.nombre.is_empty() { &u.email } else { &u.nombre })
    .fetch_one(&mut *tx)
    .await?;

    let mut subtotal = Decimal::ZERO;

    for linea in &v.lineas {
        // Datos del producto (el precio sale de la base, no del navegador)
        let prod: Option<(String, Decimal, bool, bool)> = sqlx::query_as(
            "select nombre, precio_venta, requiere_receta, activo from productos where id = $1",
        )
        .bind(linea.producto_id)
        .fetch_optional(&mut *tx)
        .await?;
        let (nombre, precio, requiere_receta, activo) =
            prod.ok_or_else(|| AppError::Solicitud("Producto no encontrado".into()))?;
        if !activo {
            return Err(AppError::Solicitud(format!("{nombre} está desactivado")));
        }
        if requiere_receta && v.receta_id.is_none() && !v.receta_verificada {
            return Err(AppError::Solicitud(format!("{nombre} requiere receta médica")));
        }

        // Lotes disponibles por orden de vencimiento (bloqueados para esta venta)
        let lotes: Vec<(Uuid, i32)> = sqlx::query_as(
            "select id, cantidad from lotes
             where producto_id = $1 and cantidad > 0
               and (fecha_vencimiento is null or fecha_vencimiento >= current_date)
             order by fecha_vencimiento nulls last, creado_en
             for update",
        )
        .bind(linea.producto_id)
        .fetch_all(&mut *tx)
        .await?;

        let disponible: i32 = lotes.iter().map(|(_, c)| c).sum();
        if disponible < linea.cantidad {
            return Err(AppError::Solicitud(format!(
                "Stock insuficiente de {nombre}: hay {disponible}, se piden {}",
                linea.cantidad
            )));
        }

        let mut pendiente = linea.cantidad;
        for (lote_id, cant_lote) in lotes {
            if pendiente == 0 {
                break;
            }
            let toma = pendiente.min(cant_lote);
            sqlx::query("update lotes set cantidad = cantidad - $2 where id = $1")
                .bind(lote_id)
                .bind(toma)
                .execute(&mut *tx)
                .await?;
            let sub = precio * Decimal::from(toma);
            sqlx::query(
                "insert into venta_detalle (venta_id, producto_id, lote_id, nombre_producto, cantidad, precio_unitario, subtotal)
                 values ($1,$2,$3,$4,$5,$6,$7)",
            )
            .bind(venta_id)
            .bind(linea.producto_id)
            .bind(lote_id)
            .bind(&nombre)
            .bind(toma)
            .bind(precio)
            .bind(sub)
            .execute(&mut *tx)
            .await?;
            subtotal += sub;
            pendiente -= toma;
        }
    }

    let descuento = v.descuento.min(subtotal);
    let total = (subtotal - descuento).round_dp(2);
    let pago_con = if v.metodo_pago == "efectivo" { v.pago_con } else { total };
    if v.metodo_pago == "efectivo" && pago_con < total {
        return Err(AppError::Solicitud("El pago en efectivo es menor que el total".into()));
    }
    let cambio = (pago_con - total).max(Decimal::ZERO).round_dp(2);

    sqlx::query("update ventas set subtotal=$2, descuento=$3, total=$4, pago_con=$5, cambio=$6 where id=$1")
        .bind(venta_id)
        .bind(subtotal.round_dp(2))
        .bind(descuento.round_dp(2))
        .bind(total)
        .bind(pago_con.round_dp(2))
        .bind(cambio)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    obtener(State(s), u, Path(venta_id)).await
}

/// Anula una venta y devuelve las unidades a los mismos lotes
async fn anular(State(s): State<AppState>, u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    u.exigir(&[])?; // solo administradores
    let mut tx = s.db.begin().await?;
    let estado: Option<String> = sqlx::query_scalar("select estado from ventas where id = $1 for update")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;
    match estado.as_deref() {
        None => return Err(AppError::NoEncontrado("Venta no encontrada".into())),
        Some("anulada") => return Err(AppError::Solicitud("La venta ya estaba anulada".into())),
        _ => {}
    }
    sqlx::query(
        "update lotes l set cantidad = l.cantidad + d.cantidad
         from (select lote_id, sum(cantidad)::int as cantidad from venta_detalle
               where venta_id = $1 and lote_id is not null group by lote_id) d
         where l.id = d.lote_id",
    )
    .bind(id)
    .execute(&mut *tx)
    .await?;
    sqlx::query("update ventas set estado = 'anulada' where id = $1").bind(id).execute(&mut *tx).await?;
    tx.commit().await?;
    obtener(State(s), u, Path(id)).await
}
