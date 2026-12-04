# ---- Compilación ----
FROM rust:1-slim AS compilar
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release

# ---- Imagen final pequeña ----
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=compilar /app/target/release/farmacia-api /usr/local/bin/farmacia-api
ENV PORT=8080
EXPOSE 8080
CMD ["farmacia-api"]
