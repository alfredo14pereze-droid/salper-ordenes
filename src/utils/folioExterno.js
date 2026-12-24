// Folio externo de las órdenes de taller de Frisa (orders.folio_externo). V235: ya
// no se captura, pero las órdenes que lo traen se siguen encontrando por él.

// Búsqueda en el módulo Frisa: folio FR o folio externo (sin importar espacios,
// guiones ni mayúsculas).
const plano = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9áéíóúüñ]/g, '')
export function coincideFolioFrisa(order, texto) {
  const q = String(texto ?? '').trim().toLowerCase()
  if (!q) return true
  const qp = plano(q)
  return [order?.order_number, order?.folio_externo].some((c) => {
    const v = String(c ?? '').toLowerCase()
    return v !== '' && (v.includes(q) || (qp !== '' && plano(v).includes(qp)))
  })
}
