import { supabase } from '../lib/supabaseClient'
import { prodRankingSemana } from '../services/produccionService'
import { fetchSurtidoTodo } from '../services/frisaSurtidoService'
import { conInventario } from '../utils/frisaSurtido'
import { conNiveles, CONFIG_INICIAL } from '../utils/frisaNiveles'
import { fechaLocal, fechaHoraLocal } from './periodos.js'
import { CORTE_CAPTURA } from './calculos.js'

// KPIs — lectura de datos. SOLO lectura (select y RPC de consulta); nada de
// aquí escribe en la base. Un "contexto" guarda lo leído para que varios KPIs
// del mismo tablero no vuelvan a pedir lo mismo. Crear uno nuevo = volver a leer.

async function todas(tabla, columnas, filtro, orden = 'id') {
  const out = []
  for (let desde = 0; ; desde += 1000) {
    let q = supabase.from(tabla).select(columnas)
    if (filtro) q = filtro(q)
    const { data, error } = await q.order(orden, { ascending: true }).range(desde, desde + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

function unaVez(fn) {
  let p = null
  return () => {
    if (!p) p = fn().catch((e) => { p = null; throw e })
    return p
  }
}

export function crearContexto() {
  if (!supabase) throw new Error('Supabase no está configurado (revisa tu archivo .env).')
  const ahora = new Date()

  const ordenes = unaVez(async () => {
    const [ords, etapas, hist] = await Promise.all([
      todas('orders', 'id, order_number, client_name, order_type_key, requested_delivery_date, status, cancelled_at, eliminada_en, items'),
      // '*' como fetchEtapasTerminadas: trae las pausas (V140).
      todas('orden_etapas', '*'),
      todas('order_status_history', 'id, order_id, changed_at', (q) => q.eq('status', 'confirmado')),
    ])
    const confirmaciones = new Map()
    for (const h of hist) {
      const prev = confirmaciones.get(h.order_id)
      if (!prev || new Date(h.changed_at) < new Date(prev)) confirmaciones.set(h.order_id, h.changed_at)
    }
    return { ordenes: ords, etapas, confirmaciones }
  })

  const produccion = unaVez(async () => {
    const [semanas, operadoras] = await Promise.all([
      todas('prod_semanas', 'id, fecha_inicio, fecha_fin, estado, importada'),
      todas('prod_operadoras', 'id, nombre, numero_operadora, puesto, activo, participa_bonos'),
    ])
    return { semanas, operadoras }
  })

  // V228 — resumen de captura por semana, sin montos (Juanis no lee prod_registros).
  const capturaSemanas = unaVez(async () => {
    const [h, m] = CORTE_CAPTURA.hora.split(':')
    const { data, error } = await supabase.rpc('kpi_captura_semanas', {
      p_dias: CORTE_CAPTURA.diasDespuesDelFin,
      p_hora: `${h}:${m}:00`,
    })
    if (error) throw error
    return { capturaSemanas: data || [] }
  })

  // prod_ranking_semana: la misma función de Premios (solo lectura).
  // Se guarda la PROMESA por semana: muchas tarjetas piden la misma semana a la
  // vez y así se llama una sola vez.
  const pedidas = new Map()
  async function rankings(semanas) {
    for (const s of semanas) {
      if (!pedidas.has(s.id)) {
        pedidas.set(
          s.id,
          prodRankingSemana(s.id).then(({ data, error }) => {
            if (error) {
              pedidas.delete(s.id)
              throw error
            }
            return data || []
          }),
        )
      }
    }
    const out = new Map()
    await Promise.all(semanas.map(async (s) => out.set(s.id, await pedidas.get(s.id))))
    return out
  }

  const frisa = unaVez(async () => {
    const [{ data, error }, cfg] = await Promise.all([
      fetchSurtidoTodo(),
      supabase.from('frisa_niveles_config').select('*').maybeSingle(),
    ])
    if (error) throw error
    if (cfg.error) throw cfg.error
    // Igual que la pestaña Niveles: niveles sobre el disponible (real − apartado).
    const filas = conNiveles(conInventario(data.productos, data.surtidos, data.lineas), cfg.data || CONFIG_INICIAL)
    return { filas, surtidos: data.surtidos }
  })

  return { hoy: fechaLocal(ahora), ahora: fechaHoraLocal(ahora), ordenes, produccion, capturaSemanas, rankings, frisa }
}

// ---------------------------------------------------------------------------
// Asignaciones (V228, tabla kpi_asignaciones). RLS: cada quien lee las suyas;
// admin_general lee todas (por eso "Mis KPIs" filtra por usuario siempre).

export async function fetchMisAsignaciones(usuarioId) {
  if (!supabase || !usuarioId) return []
  const { data, error } = await supabase
    .from('kpi_asignaciones')
    .select('*')
    .eq('usuario_id', usuarioId)
    .eq('activo', true)
    .order('orden', { ascending: true })
  if (error) throw error
  return data || []
}

export async function fetchTodasAsignaciones() {
  if (!supabase) return []
  return todas('kpi_asignaciones', '*', (q) => q.eq('activo', true))
}
