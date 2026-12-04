//! Resumen para la pantalla de inicio

use super::{uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{extract::State, routing::get, Json, Router};
use serde_json::{json, Value};

pub fn router() -> Router<AppState> {
    Router::new().route("/reportes/resumen", get(resumen))
}

async fn resumen(State(s): State<AppState>, _u: Usuario) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "with hoy as (select (now() at time zone 'America/Managua')::date as d)
         select
           (select coalesce(sum(total),0) from ventas, hoy
             where estado='completada' and (fecha at time zone 'America/Managua')::date = hoy.d) as ventas_hoy,
           (select count(*) from ventas, hoy
             where estado='completada' and (fecha at time zone 'America/Managua')::date = hoy.d) as num_ventas_hoy,
           (select coalesce(sum(total),0) from ventas, hoy
             where estado='completada' and date_trunc('month', (fecha at time zone 'America/Managua')) = date_trunc('month', hoy.d::timestamp)) as ventas_mes,
           (select count(*) from productos where activo) as productos,
           (select count(*) from v_productos_stock where activo and stock_minimo > 0 and stock <= stock_minimo) as stock_bajo,
           (select count(*) from lotes, ajustes a where a.id = 1 and cantidad > 0 and fecha_vencimiento is not null
              and fecha_vencimiento <= current_date + a.dias_alerta_vencimiento) as por_vencer,
           (select coalesce(json_agg(x), '[]'::json) from (
              select d.nombre_producto as nombre, sum(d.cantidad)::int as unidades
              from venta_detalle d join ventas v on v.id = d.venta_id, hoy
              where v.estado='completada' and date_trunc('month', (v.fecha at time zone 'America/Managua')) = date_trunc('month', hoy.d::timestamp)
              group by d.nombre_producto order by 2 desc limit 5) x) as mas_vendidos",
    ))
    .fetch_optional(&s.db)
    .await?;
    Ok(Json(v.unwrap_or(json!({}))))
}
