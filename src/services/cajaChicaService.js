import { supabase } from '../lib/supabaseClient'
import { ordenarMovimientos } from '../utils/cajaChica'

const SIN_CONFIG = { data: null, error: new Error('Supabase no está configurado (revisa tu archivo .env).') }
const PAGINA = 1000 // Supabase corta cada consulta en 1,000 filas sin avisar

// V229 — todos los movimientos vigentes con su saldo corrido (vista con RLS:
// sin el permiso caja.usar regresa vacío).
export async function fetchMovimientosCaja() {
  if (!supabase) return SIN_CONFIG
  const filas = []
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from('caja_chica_movimientos_saldo')
      .select('id, fecha, concepto, tipo, monto, notas, orden, saldo, creado_por, creado_en, editado_por, editado_en')
      .order('fecha').order('orden')
      .range(desde, desde + PAGINA - 1)
    if (error) return { data: null, error }
    filas.push(...data)
    if (data.length < PAGINA) return { data: ordenarMovimientos(filas), error: null }
  }
}

// Quién capturó o editó: { id: nombre }. admin_general puede leer todos los perfiles.
export async function fetchNombresCaja() {
  if (!supabase) return SIN_CONFIG
  const { data, error } = await supabase.from('profiles').select('id, full_name')
  return { data: error ? null : Object.fromEntries(data.map((p) => [p.id, p.full_name])), error }
}

const parametros = (m) => ({ p_fecha: m.fecha, p_concepto: m.concepto, p_tipo: m.tipo, p_monto: m.monto, p_notas: m.notas || null })

export async function crearMovimientoCaja(m) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc('caja_chica_crear', parametros(m))
}

export async function editarMovimientoCaja(id, m) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc('caja_chica_editar', { p_id: id, ...parametros(m) })
}

export async function eliminarMovimientoCaja(id) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc('caja_chica_eliminar', { p_id: id })
}
