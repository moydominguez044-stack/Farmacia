//! API de la Farmacia — Rust (Axum + sqlx) sobre PostgreSQL de Supabase.
//!
//! Variables de entorno (ver .env.example):
//!   DATABASE_URL        cadena de conexión de Supabase (Session pooler)
//!   SUPABASE_URL        https://<proyecto>.supabase.co
//!   SUPABASE_ANON_KEY   clave pública (anon / publishable) del proyecto
//!   ORIGENES_PERMITIDOS lista separada por comas para CORS (opcional)
//!   PORT                puerto (por defecto 8080)

mod auth;
mod error;
mod estado;
mod rutas;

use axum::{http::HeaderValue, Router};
use sqlx::postgres::PgPoolOptions;
use std::{env, net::SocketAddr, time::Duration};
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();
    tracing_subscriber::fmt()
        .with_env_filter(env::var("RUST_LOG").unwrap_or_else(|_| "info,tower_http=info".into()))
        .init();

    let database_url = env::var("DATABASE_URL").expect("Falta DATABASE_URL");
    let supabase_url = env::var("SUPABASE_URL").expect("Falta SUPABASE_URL");
    let supabase_anon = env::var("SUPABASE_ANON_KEY").expect("Falta SUPABASE_ANON_KEY");

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&database_url)
        .await
        .expect("No se pudo conectar a la base de datos");

    let estado = estado::AppState::nuevo(pool, supabase_url, supabase_anon);

    // CORS: si no se define ORIGENES_PERMITIDOS se permite cualquiera
    let cors = match env::var("ORIGENES_PERMITIDOS") {
        Ok(lista) if !lista.trim().is_empty() => {
            let origenes: Vec<HeaderValue> = lista
                .split(',')
                .filter_map(|o| o.trim().trim_end_matches('/').parse().ok())
                .collect();
            CorsLayer::new().allow_origin(origenes).allow_methods(Any).allow_headers(Any)
        }
        _ => CorsLayer::new().allow_origin(Any).allow_methods(Any).allow_headers(Any),
    };

    let app = Router::new()
        .nest("/api", rutas::router())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(estado);

    let puerto: u16 = env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8080);
    let addr = SocketAddr::from(([0, 0, 0, 0], puerto));
    tracing::info!("API Farmacia escuchando en http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
