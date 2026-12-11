// KPIs — periodos y fechas. Todo en hora de Torreón (America/Monterrey), no la
// del dispositivo. Un periodo es { clave, etiqueta, tipo, desde, hasta } con
// `desde`/`hasta` como fechas locales 'YYYY-MM-DD', ambas incluidas.
//
// Semana de producción: de miércoles a martes (la misma de Premios, V66). Se usa
// para TODOS los KPIs semanales, para que los números cuadren entre sí.

export const ZONA = 'America/Monterrey'

const fmtFecha = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
const fmtFechaHora = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function partes(fmt, valor) {
  const p = {}
  for (const { type, value } of fmt.formatToParts(valor)) p[type] = value
  return p
}

// Fecha local (Torreón) de un momento: '2026-12-10'. null si no es válida.
export function fechaLocal(valor) {
  if (valor == null || valor === '') return null
  const d = valor instanceof Date ? valor : new Date(valor)
  if (Number.isNaN(d.getTime())) return null
  const p = partes(fmtFecha, d)
  return `${p.year}-${p.month}-${p.day}`
}

// Reloj de pared local: '2026-12-10 15:28' (se puede comparar como texto).
export function fechaHoraLocal(valor) {
  if (valor == null || valor === '') return null
  const d = valor instanceof Date ? valor : new Date(valor)
  if (Number.isNaN(d.getTime())) return null
  const p = partes(fmtFechaHora, d)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

// Aritmética de fechas 'YYYY-MM-DD' sin zonas (se trabaja en UTC puro).
const aDate = (iso) => new Date(`${iso}T00:00:00Z`)
const aIso = (d) => d.toISOString().slice(0, 10)
export const sumarDias = (iso, n) => aIso(new Date(aDate(iso).getTime() + n * 86400000))
export const diaSemana = (iso) => aDate(iso).getUTCDay() // 0 domingo … 3 miércoles

// Miércoles que abre la semana de producción de una fecha.
export function inicioSemanaProduccion(iso) {
  return sumarDias(iso, -((diaSemana(iso) - 3 + 7) % 7))
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function textoFechaCorta(iso) {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MESES_CORTOS[m - 1]}`
}

function semana(desde) {
  return { tipo: 'semanal', desde, hasta: sumarDias(desde, 6) }
}

function mes(anio, mesIdx) {
  // mesIdx 0–11; se normaliza (−1 = diciembre del año anterior).
  const d = new Date(Date.UTC(anio, mesIdx, 1))
  const desde = aIso(d)
  const hasta = aIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))
  return { tipo: 'mensual', desde, hasta, nombre: `${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
}

export const PERIODOS = [
  { clave: 'semana_actual', etiqueta: 'Semana actual' },
  { clave: 'semana_anterior', etiqueta: 'Semana anterior' },
  { clave: 'mes_actual', etiqueta: 'Mes actual' },
  { clave: 'mes_anterior', etiqueta: 'Mes anterior' },
]

// Periodo listo para calcular. `hoy` = fecha local 'YYYY-MM-DD' (para pruebas).
export function resolverPeriodo(clave, hoy = fechaLocal(new Date())) {
  const base = PERIODOS.find((p) => p.clave === clave) || PERIODOS[0]
  let p
  if (base.clave === 'semana_actual') p = semana(inicioSemanaProduccion(hoy))
  else if (base.clave === 'semana_anterior') p = semana(sumarDias(inicioSemanaProduccion(hoy), -7))
  else {
    const [a, m] = hoy.split('-').map(Number)
    p = mes(a, m - 1 - (base.clave === 'mes_anterior' ? 1 : 0))
  }
  const rango = p.tipo === 'semanal' ? `mié ${textoFechaCorta(p.desde)} – mar ${textoFechaCorta(p.hasta)}` : p.nombre
  return { clave: base.clave, etiqueta: base.etiqueta, ...p, rango, hoy }
}

export const enPeriodo = (iso, periodo) => !!iso && iso >= periodo.desde && iso <= periodo.hasta

// Periodo de una asignación (kpi_asignaciones.periodo) en "Mis KPIs":
// cual = 'actual' | 'anterior'. Las 'actual' (foto de hoy) no dependen del
// periodo; se les da la semana actual solo para tener uno.
export function periodoDeAsignacion(asignacion, cual = 'actual', hoy = fechaLocal(new Date())) {
  const mensual = asignacion?.periodo === 'mensual'
  const anterior = cual === 'anterior' && asignacion?.periodo !== 'actual'
  return resolverPeriodo(`${mensual ? 'mes' : 'semana'}_${anterior ? 'anterior' : 'actual'}`, hoy)
}
