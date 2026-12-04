import { createClient } from '@supabase/supabase-js'

const CFG = window.FARMACIA_CONFIG || {}
export const API_URL = (CFG.apiUrl || '').replace(/\/$/, '')

// Supabase se usa solo para el inicio de sesión; los datos van por la API en Rust.
// Si config.js no trae supabaseUrl / supabaseAnonKey, se piden a la API.
export let supabase = null

export async function iniciarConexion() {
  let url = CFG.supabaseUrl, clave = CFG.supabaseAnonKey
  if (!url || !clave) {
    const r = await fetch(`${API_URL}/api/publico/config`)
    if (!r.ok) throw new Error(`La API respondió ${r.status}`)
    const c = await r.json()
    url = c.supabase_url; clave = c.supabase_anon_key
  }
  supabase = createClient(url, clave)
}

/** Llama a la API en Rust con el token de la sesión. */
export async function api(ruta, { metodo = 'GET', datos } = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const resp = await fetch(`${API_URL}/api${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: datos !== undefined ? JSON.stringify(datos) : undefined,
  })
  let cuerpo = null
  try { cuerpo = await resp.json() } catch { /* sin cuerpo */ }
  if (!resp.ok) throw new Error(cuerpo?.error || `Error ${resp.status}`)
  return cuerpo
}

api.get = (r) => api(r)
api.post = (r, datos) => api(r, { metodo: 'POST', datos })
api.put = (r, datos) => api(r, { metodo: 'PUT', datos })
api.del = (r) => api(r, { metodo: 'DELETE' })
