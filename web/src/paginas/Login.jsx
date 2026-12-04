import { useState } from 'react'
import { supabase } from '../lib/api.js'

export default function Login({ ajustes }) {
  const [modo, setModo] = useState('entrar') // 'entrar' | 'registro'
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [nombre, setNombre] = useState('')
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setOcupado(true); setMsg('')
    const r = modo === 'entrar'
      ? await supabase.auth.signInWithPassword({ email, password: clave })
      : await supabase.auth.signUp({ email, password: clave, options: { data: { nombre } } })
    setOcupado(false)
    if (r.error) return setMsg(r.error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : r.error.message)
    if (modo === 'registro' && !r.data.session) setMsg('Cuenta creada. Revise su correo para confirmarla y luego inicie sesión.')
  }

  return (
    <div className="pantalla-centro login">
      <form className="tarjeta login-caja" onSubmit={enviar}>
        <div className="login-logo">
          {ajustes.logo_url ? <img src={ajustes.logo_url} alt="" /> : <span>💊</span>}
        </div>
        <h2>{ajustes.nombre_farmacia || 'Farmacia'}</h2>
        <p className="tenue">{modo === 'entrar' ? 'Inicie sesión para continuar' : 'Crear una cuenta nueva'}</p>
        {modo === 'registro' && (
          <label className="campo"><span>Nombre</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </label>
        )}
        <label className="campo"><span>Correo</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="campo"><span>Contraseña</span>
          <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} required minLength={6} />
        </label>
        {msg && <div className="alerta-error">{msg}</div>}
        <button className="btn btn-bloque" disabled={ocupado}>
          {ocupado ? 'Un momento…' : modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
        </button>
        <button type="button" className="btn-enlace" onClick={() => { setModo(modo === 'entrar' ? 'registro' : 'entrar'); setMsg('') }}>
          {modo === 'entrar' ? '¿No tiene cuenta? Regístrese' : 'Ya tengo cuenta'}
        </button>
        <p className="tenue peq">El primer usuario registrado queda como administrador.</p>
      </form>
    </div>
  )
}
