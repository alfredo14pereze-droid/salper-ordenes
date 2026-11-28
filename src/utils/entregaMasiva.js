// Entrega masiva (sin UI): marcar varias órdenes como entregadas de una vez.
// Cada orden pasa, una por una, por las mismas reglas que el botón del detalle.
// V226: se entregan directo solo las que no llevan cobro o ya están pagadas;
// las que tienen saldo quedan en "Cobrar al entregar" (se abren en el modal).

// Órdenes que se pueden entregar: no canceladas, no eliminadas, no entregadas.
// soloListas = solo las que ya están en "Terminado" (lista para entregar).
export function ordenesEntregables(orders, { soloListas = true, busqueda = '' } = {}) {
  const q = String(busqueda || '').trim().toLowerCase()
  return (orders || []).filter((o) => {
    if (o.cancelled_at || o.eliminada_en || o.status === 'completado') return false
    if (o.order_type_key === 'frisa') return false // V203: Frisa termina al subir a bodega
    if (soloListas && o.status !== 'terminado') return false
    if (!q) return true
    return [o.order_number, o.client_name, o.equipo, o.numero_corte]
      .some((v) => String(v || '').toLowerCase().includes(q))
  })
}

// ¿El error es por requisitos (precio / factura) y se puede forzar?
export function esBloqueoDeRequisitos(mensaje) {
  return /^No se puede marcar como entregada/.test(String(mensaje || ''))
}

// Entrega las órdenes `ids` una por una con `entregar(id, opciones)` (que
// regresa { error }). Nunca se detiene por una que falle.
// `entregar` también puede regresar { porCobrar: { resto } }: la orden tiene saldo
// y no se entrega aquí.
// Regresa { entregadas: [id], porCobrar: [{ id, resto }], bloqueadas: [{ id, mensaje }], errores: [{ id, mensaje }] }.
export async function entregarVarias(ids, entregar, { forzar = false, motivo = null, onProgreso } = {}) {
  const resultado = { entregadas: [], porCobrar: [], bloqueadas: [], errores: [] }
  let n = 0
  for (const id of ids) {
    let mensaje = null
    let porCobrar = null
    try {
      const r = (await entregar(id, { forzar, motivo })) || {}
      if (r.error) mensaje = r.error.message || String(r.error)
      else if (r.porCobrar) porCobrar = r.porCobrar
    } catch (e) {
      mensaje = e?.message || String(e)
    }
    if (porCobrar) resultado.porCobrar.push({ id, ...porCobrar })
    else if (!mensaje) resultado.entregadas.push(id)
    else if (esBloqueoDeRequisitos(mensaje)) resultado.bloqueadas.push({ id, mensaje })
    else resultado.errores.push({ id, mensaje })
    n += 1
    onProgreso?.(n, ids.length)
  }
  return resultado
}

// "No se puede marcar como entregada. Falta precio en: X." → "Falta precio en: X."
export function motivoBloqueo(mensaje) {
  return String(mensaje || '').replace(/^No se puede marcar como entregada\.\s*/, '')
}

// V226 — Entrega de una orden desde la lista, sin modal:
//   sin cobro → 'sin_cobro'; pagada (resto $0) → 'liquidado';
//   falta precio → el mismo bloqueo de siempre (con forzar: a crédito, con motivo);
//   con saldo → { porCobrar } (se cobra en el modal).
// `api` = { fetchCobro, entregarConCobro } (inyectado para poder probarlo).
export async function entregarSinModal(id, { forzar = false, motivo = null } = {}, api) {
  const { data: c, error } = await api.fetchCobro(id)
  if (error) return { error }
  if (!c) return { error: new Error('Orden no encontrada.') }
  if (c.bloqueo) {
    if (!forzar) return { error: new Error(c.bloqueo) }
    return api.entregarConCobro(id, { condicion: c.caso === 'sin_cobro' ? 'sin_cobro' : 'credito', forzar: true, motivo })
  }
  if (c.caso === 'sin_cobro') return api.entregarConCobro(id, { condicion: 'sin_cobro' })
  if (!c.total_incompleto && Number(c.resto) <= 0) return api.entregarConCobro(id, { condicion: 'liquidado' })
  return { porCobrar: { resto: Number(c.resto) || 0, pedido: c.pedido?.folio || null } }
}
