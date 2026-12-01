// Parte pura de useFiltrosUrl (hooks/useFiltrosUrl.js): pasar los filtros a
// los query params de la URL y de regreso, sin tocar los demás (?tab=…).

export function leerFiltros(search, nombres) {
  const params = new URLSearchParams(search)
  return Object.fromEntries(nombres.map((n) => [n, params.get(n) || '']))
}

// Regresa el texto de la query nueva. Un filtro vacío no deja rastro en la URL.
export function escribirFiltros(search, valores) {
  const params = new URLSearchParams(search)
  for (const [n, v] of Object.entries(valores)) {
    if (v === '' || v === null || v === undefined || v === false) params.delete(n)
    else params.set(n, v === true ? '1' : String(v))
  }
  return params.toString()
}

// 'YYYY-MM-DD' de una fecha guardada (date o timestamptz), en la hora de este
// dispositivo: cortar el ISO con slice(0, 10) daría el día siguiente después
// de las 6 de la tarde en Torreón.
export function diaLocal(valor) {
  if (!valor) return ''
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor
  const d = new Date(valor)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ¿La fecha cae en el rango? Los dos extremos cuentan; vacío = sin límite. Con
// rango puesto, lo que no tiene fecha queda fuera.
export function enRango(valor, desde, hasta) {
  if (!desde && !hasta) return true
  const dia = diaLocal(valor)
  if (!dia) return false
  return (!desde || dia >= desde) && (!hasta || dia <= hasta)
}

const ddmmaaaa = (f) => f.split('-').reverse().join('/')

// Para el subtítulo del reporte: "Del 01/11/2026 al 30/11/2026".
export function textoRango(desde, hasta) {
  if (desde && hasta) return `Del ${ddmmaaaa(desde)} al ${ddmmaaaa(hasta)}`
  if (desde) return `Desde el ${ddmmaaaa(desde)}`
  if (hasta) return `Hasta el ${ddmmaaaa(hasta)}`
  return ''
}
