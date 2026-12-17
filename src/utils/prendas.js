// V64 — resumen corto de las prendas de una orden para el Dashboard:
// "Short", "Playera y Short", "Playera, Short y Chamarra". Nombres únicos
// (sin distinguir mayúsculas), en el orden en que se capturaron.
export function resumenPrendas(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const vistos = new Set()
  const nombres = []
  for (const item of items) {
    const nombre = typeof item?.garment === 'string' ? item.garment.trim() : ''
    if (!nombre || vistos.has(nombre.toLowerCase())) continue
    vistos.add(nombre.toLowerCase())
    nombres.push(nombre)
  }
  if (nombres.length <= 1) return nombres[0] || ''
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

// V231 — cantidades totales para la tarjeta del Dashboard (sin desglose por
// talla, pedido del usuario). Agrupa por nombre de prenda (sin distinguir
// mayúsculas), en el orden en que se capturaron. Tolerante a tallas/cantidades
// vacías o raras (V59). V232: regresa datos (no texto) para que la tarjeta pinte
// cada número aparte del nombre y un nombre largo nunca tape la cantidad.
// null si no hay piezas.
export function resumenCantidades(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const grupos = new Map()
  let total = 0
  for (const item of items) {
    const sizes = Array.isArray(item?.sizes) ? item.sizes : []
    const piezas = sizes.reduce((s, sz) => s + (Number(sz?.cantidad) || 0), 0)
    if (piezas <= 0) continue
    total += piezas
    const nombre = (typeof item?.garment === 'string' ? item.garment.trim() : '') || 'Prenda'
    const clave = nombre.toLowerCase()
    const g = grupos.get(clave)
    if (g) g.piezas += piezas
    else grupos.set(clave, { nombre, piezas })
  }
  if (total === 0) return null
  return { total, porPrenda: [...grupos.values()] }
}
