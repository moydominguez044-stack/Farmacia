use crate::auth::Usuario;
use sqlx::PgPool;
use std::{
    collections::HashMap,
    sync::Arc,
    time::Instant,
};
use tokio::sync::RwLock;

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub http: reqwest::Client,
    pub supabase_url: String,
    pub supabase_anon: String,
    /// Caché de tokens validados (token -> usuario, momento de validación)
    pub cache_tokens: Arc<RwLock<HashMap<String, (Usuario, Instant)>>>,
}

impl AppState {
    pub fn nuevo(db: PgPool, supabase_url: String, supabase_anon: String) -> Self {
        Self {
            db,
            http: reqwest::Client::new(),
            supabase_url: supabase_url.trim_end_matches('/').to_string(),
            supabase_anon,
            cache_tokens: Arc::new(RwLock::new(HashMap::new())),
        }
    }
}
