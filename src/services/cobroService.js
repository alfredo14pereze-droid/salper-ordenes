import { supabase } from '../lib/supabaseClient'

// V226 — Entrega con cobro. orden_cobro: total (cantidad surtida × precio),
// pagos previos y resto; a nivel pedido si la orden está en uno.
// entregar_orden_cobro: entrega + pagos + condición (liquidado / crédito /
// sin cobro) en una sola transacción.

function ensureClient() {
  if (!supabase) return { error: new Error('Supabase no está configurado (revisa tu archivo .env).') }
  return { error: null }
}

export async function fetchCobro(orderId) {
  const { error: cfgError } = ensureClient()
  if (cfgError) return { data: null, error: cfgError }
  return supabase.rpc('orden_cobro', { p_order_id: orderId })
}

export async function entregarConCobro(orderId, {
  condicion, pagos = [], fechaLimite = null, nota = null, forzar = false, motivo = null,
} = {}) {
  const { error: cfgError } = ensureClient()
  if (cfgError) return { data: null, error: cfgError }
  return supabase.rpc('entregar_orden_cobro', {
    p_order_id: orderId,
    p_condicion: condicion,
    p_pagos: pagos,
    p_credito_fecha_limite: fechaLimite || null,
    p_credito_nota: nota || null,
    p_forzar: forzar,
    p_motivo: motivo || null,
  })
}

// V227 — órdenes entregadas a crédito con saldo (para la etiqueta de la lista).
// Sin permiso de ver dinero regresa vacío.
export async function fetchCreditosPendientes() {
  const { error: cfgError } = ensureClient()
  if (cfgError) return { data: [], error: cfgError }
  return supabase.rpc('creditos_pendientes')
}

// V227 — abono a una orden entregada a crédito (al pedido si está en uno).
// Si el saldo llega a $0, la orden pasa sola a liquidada.
export async function registrarAbonoCobro(orderId, pagos, nota = null) {
  const { error: cfgError } = ensureClient()
  if (cfgError) return { data: null, error: cfgError }
  return supabase.rpc('registrar_abono_cobro', { p_order_id: orderId, p_pagos: pagos, p_nota: nota || null })
}
