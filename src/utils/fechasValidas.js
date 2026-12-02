// Fechas que se capturan a mano en una orden. El campo de fecha del navegador
// deja escribir el año incompleto: "26" se guardó como el año 0026 en ESC-030
// (2026-12-01) y Estadísticas la contó como 730,000 días de producción.
export const FECHA_MINIMA = '2020-01-01'
export const FECHA_MAXIMA = '2100-12-31'

const ANIO_MIN = 2000

// El año de una fecha guardada ('YYYY-MM-DD' o timestamp), o null.
function anioDe(valor) {
  const m = /^(\d{4,})-/.exec(String(valor ?? ''))
  if (m) return Number(m[1])
  const d = valor ? new Date(valor) : null
  return d && !Number.isNaN(d.getTime()) ? d.getFullYear() : null
}

// Para Estadísticas: una fecha así no se puede usar para medir tiempos.
export function fechaImposible(valor) {
  const a = anioDe(valor)
  return a !== null && (a < ANIO_MIN || a > 2100)
}

// Para los formularios: mensaje de error, o null si está bien (vacía = bien).
export function errorFecha(valor, etiqueta) {
  if (!valor) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor < FECHA_MINIMA || valor > FECHA_MAXIMA) {
    return `Revisa la ${etiqueta}: el año debe llevar 4 números (por ejemplo ${new Date().getFullYear()}).`
  }
  return null
}
