//! Proveedores

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, State},
    routing::{get, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::Value;
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/proveedores", get(listar).post(crear))
        .route("/proveedores/{id}", put(editar))
}

async fn listar(State(s): State<AppState>, _u: Usuario) -> Resultado<JsonValor> {
    let v: Value = sqlx::query_scalar(&lista_json(
        "select p.*, (select count(*) from compras c where c.proveedor_id = p.id) as num_compras
         from proveedores p order by p.activo desc, p.nombre",
    ))
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct Proveedor {
    nombre: String,
    #[serde(default)]
    ruc: String,
    #[serde(default)]
    contacto: String,
    #[serde(default)]
    telefono: String,
    #[serde(default)]
    correo: String,
    #[serde(default)]
    direccion: String,
    #[serde(default = "verdadero")]
    activo: bool,
}
fn verdadero() -> bool { true }

async fn crear(State(s): State<AppState>, u: Usuario, Json(p): Json<Proveedor>) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    if p.nombre.trim().is_empty() {
        return Err(AppError::Solicitud("El nombre es obligatorio".into()));
    }
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into proveedores (nombre, ruc, contacto, telefono, correo, direccion, activo)
         values ($1,$2,$3,$4,$5,$6,$7) returning *",
    ))
    .bind(p.nombre.trim())
    .bind(p.ruc)
    .bind(p.contacto)
    .bind(p.telefono)
    .bind(p.correo)
    .bind(p.direccion)
    .bind(p.activo)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn editar(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(p): Json<Proveedor>,
) -> Resultado<JsonValor> {
    u.exigir(&["bodega"])?;
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update proveedores set nombre=$2, ruc=$3, contacto=$4, telefono=$5, correo=$6, direccion=$7, activo=$8
         where id = $1 returning *",
    ))
    .bind(id)
    .bind(p.nombre.trim())
    .bind(p.ruc)
    .bind(p.contacto)
    .bind(p.telefono)
    .bind(p.correo)
    .bind(p.direccion)
    .bind(p.activo)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Proveedor no encontrado".into()))
}
