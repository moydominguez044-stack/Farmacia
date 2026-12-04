//! Autenticación: el frontend inicia sesión con Supabase Auth y envía
//! `Authorization: Bearer <token>`. La API valida el token preguntándole
//! a Supabase (/auth/v1/user), así funciona con claves JWT nuevas o antiguas.

use crate::{error::AppError, estado::AppState};
use axum::{extract::FromRequestParts, http::request::Parts};
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};
use uuid::Uuid;

const DURACION_CACHE: Duration = Duration::from_secs(120);

#[derive(Debug, Clone, Serialize)]
pub struct Usuario {
    pub id: Uuid,
    pub email: String,
    pub nombre: String,
    pub rol: String,
}

impl Usuario {
    pub fn es_admin(&self) -> bool {
        self.rol == "admin"
    }
    /// Devuelve error si el rol del usuario no está en la lista
    pub fn exigir(&self, roles: &[&str]) -> Result<(), AppError> {
        if self.es_admin() || roles.contains(&self.rol.as_str()) {
            Ok(())
        } else {
            Err(AppError::SinPermiso)
        }
    }
}

#[derive(Deserialize)]
struct UsuarioSupabase {
    id: Uuid,
    email: Option<String>,
}

impl FromRequestParts<AppState> for Usuario {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, estado: &AppState) -> Result<Self, Self::Rejection> {
        let token = parts
            .headers
            .get("authorization")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(str::to_string)
            .ok_or(AppError::NoAutenticado)?;

        // 1) ¿Está en caché?
        if let Some((u, cuando)) = estado.cache_tokens.read().await.get(&token) {
            if cuando.elapsed() < DURACION_CACHE {
                return Ok(u.clone());
            }
        }

        // 2) Validar con Supabase
        let resp = estado
            .http
            .get(format!("{}/auth/v1/user", estado.supabase_url))
            .header("apikey", &estado.supabase_anon)
            .bearer_auth(&token)
            .send()
            .await
            .map_err(|e| AppError::Interno(format!("No se pudo validar la sesión: {e}")))?;
        if !resp.status().is_success() {
            return Err(AppError::NoAutenticado);
        }
        let su: UsuarioSupabase = resp.json().await.map_err(|_| AppError::NoAutenticado)?;
        let email = su.email.unwrap_or_default();

        // 3) Buscar (o crear) su perfil con el rol
        let perfil: Option<(String, String, bool)> =
            sqlx::query_as("select nombre, rol, activo from perfiles where id = $1")
                .bind(su.id)
                .fetch_optional(&estado.db)
                .await?;
        let (nombre, rol) = match perfil {
            Some((_, _, false)) => return Err(AppError::SinPermiso),
            Some((n, r, true)) => (n, r),
            None => {
                let (n, r): (String, String) = sqlx::query_as(
                    "insert into perfiles (id, email, nombre, rol)
                     values ($1, $2, split_part($2, '@', 1),
                             case when exists (select 1 from perfiles) then 'cajero' else 'admin' end)
                     on conflict (id) do update set email = excluded.email
                     returning nombre, rol",
                )
                .bind(su.id)
                .bind(&email)
                .fetch_one(&estado.db)
                .await?;
                (n, r)
            }
        };

        let usuario = Usuario { id: su.id, email, nombre, rol };
        let mut cache = estado.cache_tokens.write().await;
        if cache.len() > 1000 {
            cache.retain(|_, (_, t)| t.elapsed() < DURACION_CACHE);
        }
        cache.insert(token, (usuario.clone(), Instant::now()));
        Ok(usuario)
    }
}
