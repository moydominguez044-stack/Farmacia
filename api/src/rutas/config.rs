//! Configuración editable desde la app: ajustes, botones y usuarios.

use super::{lista_json, uno_json, JsonValor};
use crate::{auth::Usuario, error::*, estado::AppState};
use axum::{
    extract::{Path, State},
    routing::{get, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

pub fn router() -> Router<AppState> {
    Router::new()
        // Público (sin sesión): nombre, color y logo para la pantalla de login
        .route("/publico/config", get(config_publica))
        .route("/yo", get(yo))
        .route("/ajustes", get(obtener_ajustes).put(guardar_ajustes))
        .route("/botones", get(listar_botones).post(crear_boton))
        .route("/botones/orden", put(reordenar_botones))
        .route("/botones/{id}", put(editar_boton).delete(borrar_boton))
        .route("/usuarios", get(listar_usuarios))
        .route("/usuarios/{id}", put(editar_usuario))
}

const SQL_AJUSTES: &str = "select * from ajustes where id = 1";

async fn config_publica(State(s): State<AppState>) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "select nombre_farmacia, color_primario, logo_url, moneda from ajustes where id = 1",
    ))
    .fetch_optional(&s.db)
    .await?;
    let mut v = v.unwrap_or(json!({}));
    // Datos públicos de Supabase para que el frontend no los necesite en config.js
    v["supabase_url"] = json!(s.supabase_url);
    v["supabase_anon_key"] = json!(s.supabase_anon);
    Ok(Json(v))
}

async fn yo(u: Usuario) -> Json<Usuario> {
    Json(u)
}

async fn obtener_ajustes(State(s): State<AppState>, _u: Usuario) -> Resultado<JsonValor> {
    let v: Option<Value> = sqlx::query_scalar(&uno_json(SQL_AJUSTES)).fetch_optional(&s.db).await?;
    Ok(Json(v.unwrap_or(json!({}))))
}

#[derive(Deserialize)]
struct Ajustes {
    nombre_farmacia: String,
    #[serde(default)]
    ruc: String,
    #[serde(default)]
    direccion: String,
    #[serde(default)]
    telefono: String,
    #[serde(default = "moneda_def")]
    moneda: String,
    #[serde(default = "color_def")]
    color_primario: String,
    #[serde(default)]
    logo_url: String,
    #[serde(default)]
    pie_recibo: String,
    #[serde(default = "dias_def")]
    dias_alerta_vencimiento: i32,
}
fn moneda_def() -> String { "C$".into() }
fn color_def() -> String { "#0E7C66".into() }
fn dias_def() -> i32 { 90 }

async fn guardar_ajustes(State(s): State<AppState>, u: Usuario, Json(a): Json<Ajustes>) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    sqlx::query(
        "update ajustes set nombre_farmacia=$1, ruc=$2, direccion=$3, telefono=$4, moneda=$5,
         color_primario=$6, logo_url=$7, pie_recibo=$8, dias_alerta_vencimiento=$9 where id = 1",
    )
    .bind(a.nombre_farmacia.trim())
    .bind(a.ruc)
    .bind(a.direccion)
    .bind(a.telefono)
    .bind(a.moneda)
    .bind(a.color_primario)
    .bind(a.logo_url)
    .bind(a.pie_recibo)
    .bind(a.dias_alerta_vencimiento.max(1))
    .execute(&s.db)
    .await?;
    obtener_ajustes(State(s), u).await
}

// ----------------------------- Botones -----------------------------

/// Los admin ven todos los botones; los demás solo los visibles para su rol
async fn listar_botones(State(s): State<AppState>, u: Usuario) -> Resultado<JsonValor> {
    let sql = lista_json(
        "select * from botones
         where $1 or (visible and (cardinality(roles) = 0 or $2 = any(roles)))
         order by orden, etiqueta",
    );
    let v: Value = sqlx::query_scalar(&sql).bind(u.es_admin()).bind(&u.rol).fetch_one(&s.db).await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct Boton {
    etiqueta: String,
    #[serde(default = "icono_def")]
    icono: String,
    #[serde(default = "tipo_def")]
    tipo: String,
    destino: String,
    #[serde(default)]
    color: String,
    #[serde(default = "ubicacion_def")]
    ubicacion: String,
    #[serde(default)]
    roles: Vec<String>,
    #[serde(default)]
    orden: i32,
    #[serde(default = "verdadero")]
    visible: bool,
}
fn icono_def() -> String { "🔹".into() }
fn tipo_def() -> String { "ruta".into() }
fn ubicacion_def() -> String { "ambos".into() }
fn verdadero() -> bool { true }

impl Boton {
    fn validar(&self) -> Resultado<()> {
        if self.etiqueta.trim().is_empty() || self.destino.trim().is_empty() {
            return Err(AppError::Solicitud("El botón necesita etiqueta y destino".into()));
        }
        Ok(())
    }
}

async fn crear_boton(State(s): State<AppState>, u: Usuario, Json(b): Json<Boton>) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    b.validar()?;
    let v: Value = sqlx::query_scalar(&uno_json(
        "insert into botones (etiqueta, icono, tipo, destino, color, ubicacion, roles, orden, visible)
         values ($1,$2,$3,$4,$5,$6,$7,
                 case when $8 = 0 then (select coalesce(max(orden),0)+1 from botones where orden < 99) else $8 end,
                 $9)
         returning *",
    ))
    .bind(b.etiqueta.trim())
    .bind(b.icono)
    .bind(b.tipo)
    .bind(b.destino.trim())
    .bind(b.color)
    .bind(b.ubicacion)
    .bind(b.roles)
    .bind(b.orden)
    .bind(b.visible)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(v))
}

async fn editar_boton(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(b): Json<Boton>,
) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    b.validar()?;
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update botones set etiqueta=$2, icono=$3, tipo=$4, destino=$5, color=$6, ubicacion=$7,
         roles=$8, orden=$9, visible=$10 where id=$1 returning *",
    ))
    .bind(id)
    .bind(b.etiqueta.trim())
    .bind(b.icono)
    .bind(b.tipo)
    .bind(b.destino.trim())
    .bind(b.color)
    .bind(b.ubicacion)
    .bind(b.roles)
    .bind(b.orden)
    .bind(b.visible)
    .fetch_optional(&s.db)
    .await?;
    v.map(Json).ok_or(AppError::NoEncontrado("Botón no encontrado".into()))
}

async fn borrar_boton(State(s): State<AppState>, u: Usuario, Path(id): Path<Uuid>) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    sqlx::query("delete from botones where id = $1").bind(id).execute(&s.db).await?;
    Ok(Json(json!({ "ok": true })))
}

/// Recibe la lista de ids en el nuevo orden
async fn reordenar_botones(State(s): State<AppState>, u: Usuario, Json(ids): Json<Vec<Uuid>>) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    let mut tx = s.db.begin().await?;
    for (i, id) in ids.iter().enumerate() {
        sqlx::query("update botones set orden = $2 where id = $1")
            .bind(id)
            .bind(i as i32 + 1)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(json!({ "ok": true })))
}

// ----------------------------- Usuarios -----------------------------

async fn listar_usuarios(State(s): State<AppState>, u: Usuario) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    let v: Value = sqlx::query_scalar(&lista_json("select * from perfiles order by creado_en"))
        .fetch_one(&s.db)
        .await?;
    Ok(Json(v))
}

#[derive(Deserialize)]
struct EditarUsuario {
    nombre: String,
    rol: String,
    activo: bool,
}

async fn editar_usuario(
    State(s): State<AppState>,
    u: Usuario,
    Path(id): Path<Uuid>,
    Json(e): Json<EditarUsuario>,
) -> Resultado<JsonValor> {
    u.exigir(&[])?;
    if id == u.id && (e.rol != "admin" || !e.activo) {
        return Err(AppError::Solicitud("No puede quitarse a sí mismo el rol de administrador".into()));
    }
    let v: Option<Value> = sqlx::query_scalar(&uno_json(
        "update perfiles set nombre=$2, rol=$3, activo=$4 where id=$1 returning *",
    ))
    .bind(id)
    .bind(e.nombre)
    .bind(e.rol)
    .bind(e.activo)
    .fetch_optional(&s.db)
    .await?;
    s.cache_tokens.write().await.clear();
    v.map(Json).ok_or(AppError::NoEncontrado("Usuario no encontrado".into()))
}
