import { createClient } from '@supabase/supabase-js'

const CFG = window.FARMACIA_CONFIG || {}
export const API_URL = (CFG.apiUrl || '').replace(/\/$/, '')

// Supabase se usa solo para el inicio de sesión; los datos van por la API en Rust
export const supabase = createClient(CFG.supabaseUrl || 'https://x.supabase.co', CFG.supabaseAnonKey || 'x')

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
