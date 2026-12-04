use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("No autenticado")]
    NoAutenticado,
    #[error("No tiene permiso para esta acción")]
    SinPermiso,
    #[error("{0}")]
    NoEncontrado(String),
    #[error("{0}")]
    Solicitud(String),
    #[error("Error de base de datos: {0}")]
    Db(#[from] sqlx::Error),
    #[error("Error interno: {0}")]
    Interno(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let codigo = match &self {
            AppError::NoAutenticado => StatusCode::UNAUTHORIZED,
            AppError::SinPermiso => StatusCode::FORBIDDEN,
            AppError::NoEncontrado(_) => StatusCode::NOT_FOUND,
            AppError::Solicitud(_) => StatusCode::BAD_REQUEST,
            AppError::Db(sqlx::Error::RowNotFound) => StatusCode::NOT_FOUND,
            AppError::Db(sqlx::Error::Database(e)) if e.is_unique_violation() => StatusCode::CONFLICT,
            AppError::Db(sqlx::Error::Database(e)) if e.is_check_violation() || e.is_foreign_key_violation() => {
                StatusCode::BAD_REQUEST
            }
            _ => StatusCode::INTERNAL_SERVER_ERROR,
        };
        let mensaje = match &self {
            AppError::Db(sqlx::Error::RowNotFound) => "Registro no encontrado".to_string(),
            AppError::Db(sqlx::Error::Database(e)) if e.is_unique_violation() => {
                "Ya existe un registro con ese valor (por ejemplo, el código)".to_string()
            }
            AppError::Db(sqlx::Error::Database(e)) if e.is_foreign_key_violation() => {
                "No se puede completar: el registro está relacionado con otros datos".to_string()
            }
            otro => otro.to_string(),
        };
        if codigo == StatusCode::INTERNAL_SERVER_ERROR {
            tracing::error!("{self:?}");
        }
        (codigo, Json(json!({ "error": mensaje }))).into_response()
    }
}

pub type Resultado<T> = Result<T, AppError>;
