//! Clientes y recetas médicas

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, Query, State},
    routing::{delete, get},
    Json, Router,
};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/clientes", get(listar).post(crear))
        .route("/clientes/{id}", get(obtener).put(editar))
        .route("/clientes/{id}/recetas", get(recetas).post(crear_receta))
        .route("/recetas/{id}", delete(borrar_receta))
}

#[derive(Deserialize)]
struct Filtro {
    q: Option<String>,
}

async fn listar(State(s): State<AppState>, _u: Usuario, Query(f): Query<Filtro>) -> Resultado<JsonValor> {
    let q = f.q.unwrap_or_default().trim().to_lowercase();
    let v: Value = sqlx::query_scalar(&lista_json(
        "select c.*,
                (select count(*) from ventas v where v.cliente_id = c.id and v.estado = 'completada') as num_compras,
                (select count(*) from recetas r where r.cliente_id = c.id) as num_recetas
         from clientes c
         where $1 = '' or lower(c.nombre) like '%' || $1 || '%' or c.cedula ilike $1 || '%' or c.telefono like '%' || $1 || '%'
         order by c.nombre limit 300",
    ))
    .bind(q)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn obtener(State(s): State<AppState>, _u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "select c.*,
           (select coalesce(json_agg(r order by r.fecha desc), '[]'::json) from recetas r where r.cliente_id = c.id) as recetas,
           (select coalesce(json_agg(v order by v.fecha desc), '[]'::json) from (
               select id, numero, fecha, total, estado from ventas where cliente_id = c.id order by fecha desc limit 50) v) as ventas
         from clientes c where c.id = $1",
    ))
    .bind(id)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Cliente no encontrado".into()))
}

#[derive(Deserialize)]
struct Cliente {
    nombre: String,
    #[serde(default)]
    cedula: String,
    #[serde(default)]
    telefono: String,
    #[serde(default)]
    correo: String,
    #[serde(default)]
    direccion: String,
    #[serde(default)]
    notas: String,
}

async fn crear(State(s): State<AppState>, u: Usuario, Json(c): Json<Cliente>) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    if c.nombre.trim().is_empty() {
        return Err(AppError::Solicitud("El nombre es obligatorio".into()));
    }
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into clientes (nombre, cedula, telefono, correo, direccion, notas)
         values ($1,$2,$3,$4,$5,$6) returning *",
    ))
    .bind(c.nombre.trim())
    .bind(c.cedula)
    .bind(c.telefono)
    .bind(c.correo)
    .bind(c.direccion)
    .bind(c.notas)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn editar(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(c): Json<Cliente>,
) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update clientes set nombre=$2, cedula=$3, telefono=$4, correo=$5, direccion=$6, notas=$7
         where id = $1 returning *",
    ))
    .bind(id)
    .bind(c.nombre.trim())
    .bind(c.cedula)
    .bind(c.telefono)
    .bind(c.correo)
    .bind(c.direccion)
    .bind(c.notas)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Cliente no encontrado".into()))
}

// ------------------------------ Recetas ------------------------------

async fn recetas(State(s): State<AppState>, _u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    let v: Value = sqlx::query_scalar(&lista_json(
        "select * from recetas where cliente_id = $1 order by fecha desc, creado_en desc",
    ))
    .bind(id)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct Receta {
    #[serde(default)]
    medico: String,
    fecha: Option<NaiveDate>,
    #[serde(default)]
    detalle: String,
    #[serde(default)]
    notas: String,
}

async fn crear_receta(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(r): Json<Receta>,
) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into recetas (cliente_id, medico, fecha, detalle, notas)
         values ($1, $2, coalesce($3, current_date), $4, $5) returning *",
    ))
    .bind(id)
    .bind(r.medico)
    .bind(r.fecha)
    .bind(r.detalle)
    .bind(r.notas)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn borrar_receta(State(s): State<AppState>, u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    u.exigir(&["cajero"])?;
    sqlx::query("delete from recetas where id = $1").bind(id).execute(&s.db).await?;
    Ok(Json(json!({ "ok": true })))
}
