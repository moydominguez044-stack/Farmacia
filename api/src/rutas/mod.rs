//! Todas las rutas de la API quedan bajo /api
//! Para agregar un módulo nuevo: cree un archivo aquí, declare `mod`,
//! y agregue `.merge(su_modulo::router())`.

mod clientes;
mod compras;
mod config;
mod productos;
mod proveedores;
mod reportes;
mod ventas;

use crate::estado::AppState;
use axum::{routing::get, Json, Router};
use serde_json::{json, Value};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/salud", get(|| async { Json(json!({ "ok": true, "servicio": "farmacia-api" })) }))
        .merge(config::router())
        .merge(productos::router())
        .merge(proveedores::router())
        .merge(compras::router())
        .merge(clientes::router())
        .merge(ventas::router())
        .merge(reportes::router())
}

/// Envuelve una consulta para que Postgres devuelva un arreglo JSON
pub fn lista_json(sql: &str) -> String {
    format!("with t as ({sql}) select coalesce(json_agg(t), '[]'::json) from t")
}

/// Envuelve una consulta (select, o insert/update ... returning) para que
/// Postgres devuelva un objeto JSON
pub fn uno_json(sql: &str) -> String {
    format!("with t as ({sql}) select row_to_json(t) from t")
}

pub type JsonValor = Json<Value>;
