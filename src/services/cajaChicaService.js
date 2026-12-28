import { supabase } from '../lib/supabaseClient'
import { ordenarMovimientos } from '../utils/cajaChica'

const SIN_CONFIG = { data: null, error: new Error('Supabase no está configurado (revisa tu archivo .env).') }
const PAGINA = 1000 // Supabase corta cada consulta en 1,000 filas sin avisar

// Cada caja es un libro aparte en la base, con las mismas columnas y funciones:
// caja_chica_* (V229) y caja_fuerte_* (V236). `libro` = 'caja_chica' | 'caja_fuerte'.

// Todos los movimientos vigentes con su saldo corrido (vista con RLS: sin el
// permiso de esa caja regresa vacío).
export async function fetchMovimientosCaja(libro) {
  if (!supabase) return SIN_CONFIG
  const filas = []
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from(`${libro}_movimientos_saldo`)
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

export async function crearMovimientoCaja(libro, m) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc(`${libro}_crear`, parametros(m))
}

export async function editarMovimientoCaja(libro, id, m) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc(`${libro}_editar`, { p_id: id, ...parametros(m) })
}

export async function eliminarMovimientoCaja(libro, id) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc(`${libro}_eliminar`, { p_id: id })
}

// Arqueos: solo Caja Chica. Del más reciente al más viejo. El primero precarga el conteo.
export async function fetchArqueosCaja() {
  if (!supabase) return SIN_CONFIG
  return supabase
    .from('caja_chica_arqueos')
    .select('id, fecha_hora, conteo, cambio, total_contado, saldo_sistema, diferencia, notas, creado_por')
    .order('fecha_hora', { ascending: false })
    .limit(PAGINA)
}

// La base calcula total, saldo del sistema y diferencia.
export async function guardarArqueoCaja({ conteo, cambio, notas }) {
  if (!supabase) return SIN_CONFIG
  return supabase.rpc('caja_chica_guardar_arqueo', { p_conteo: conteo, p_cambio: cambio, p_notas: notas || null })
}
