// V229 — Caja Chica: cálculos puros de la pantalla (sin Supabase ni React).
// El saldo corrido NO se calcula aquí: lo da la vista caja_chica_movimientos_saldo.
import { crearReporte, fechaCelda, numeroCelda } from './reporte.js'
import { coincideNombre } from './buscarPorNombre.js'

export const dinero = (n) =>
  Number(n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })

// "10,250.50", "$1200" → número. null si no se entiende, es 0 o trae más de 2
// decimales: "100,50" se rechaza en vez de adivinar si son 100.50 o 10050.
export function leerMonto(texto) {
  const t = String(texto ?? '').replace(/[$\s]/g, '')
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d{1,2})?$/.test(t) || !/\d/.test(t)) return null
  const n = Number(t.replace(/,/g, ''))
  return n > 0 && n < 1e10 ? n : null
}

// El mismo orden que usa la vista para el saldo corrido.
export function ordenarMovimientos(filas) {
  const inicial = (m) => (m.tipo === 'saldo_inicial' ? 0 : 1)
  return [...filas].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : inicial(a) - inicial(b) || a.orden - b.orden))
}

export const saldoDisponible = (filas) => (filas.length ? Number(filas[filas.length - 1].saldo) : 0)

export function filtrarMovimientos(filas, { q, desde, hasta }) {
  return filas.filter((m) => (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta) && coincideNombre(q, m.concepto))
}

// En centavos, para no arrastrar errores de decimales. El saldo inicial no es depósito.
export function totalesMovimientos(filas) {
  const suma = (tipo) => filas.reduce((t, m) => (m.tipo === tipo ? t + Math.round(Number(m.monto) * 100) : t), 0) / 100
  return { cargos: suma('cargo'), depositos: suma('deposito') }
}

// Sugerencias: "PROVEEDOR 12-18 OCT" y "PROVEEDOR 19-25 OCT" → "PROVEEDOR". Se corta en la
// primera palabra con número; las más usadas primero.
export function conceptosUsados(filas) {
  const cuenta = new Map()
  for (const m of filas) {
    if (m.tipo === 'saldo_inicial') continue
    const palabras = m.concepto.trim().split(/\s+/)
    const corte = palabras.findIndex((p) => /[\d#]/.test(p))
    const base = (corte > 0 ? palabras.slice(0, corte) : palabras).join(' ')
    const clave = base.toLocaleUpperCase('es-MX')
    const previo = cuenta.get(clave)
    cuenta.set(clave, { texto: base, veces: (previo?.veces || 0) + 1 })
  }
  return [...cuenta.values()].sort((a, b) => b.veces - a.veces || a.texto.localeCompare(b.texto, 'es')).map((c) => c.texto)
}

// Mismas columnas que el Google Sheet, siempre en orden cronológico.
export function reporteCajaChica(filas, filtros = [], titulo = 'Caja Chica') {
  return crearReporte(titulo, [{
    titulo,
    columnas: ['FECHA', 'BENEFICIARIO', 'CARGOS', 'DEPOSITOS', 'SALDO'],
    filas: filas.map((m) => [
      fechaCelda(m.fecha),
      m.concepto,
      m.tipo === 'cargo' ? numeroCelda(m.monto) : null,
      m.tipo === 'deposito' ? numeroCelda(m.monto) : null,
      numeroCelda(m.saldo),
    ]),
  }], { filtros })
}

// ---- Arqueo de billetes ----
// Las mismas llaves que acepta caja_chica_guardar_arqueo (V229).
export const DENOMINACIONES = ['1000', '500', '200', '100', '50', '20', '10', '5', '2', '1', '0.5']

const centavos = (n) => Math.round(Number(n || 0) * 100)

export const conteoLimpio = (conteo) => Object.fromEntries(DENOMINACIONES.map((d) => [d, Number(conteo[d]) || 0]))

// CAMBIO es un monto directo: vacío o 0 es válido; null si no se entiende.
export const leerCambio = (texto) => (/^\s*(0+(\.0{0,2})?)?\s*$/.test(String(texto ?? '')) ? 0 : leerMonto(texto))

export const totalContado = (conteo, cambio) =>
  DENOMINACIONES.reduce((t, d) => t + (conteo[d] || 0) * centavos(d), centavos(cambio)) / 100

export const diferenciaArqueo = (total, saldo) => (centavos(total) - centavos(saldo)) / 100

export function textoDiferencia(d) {
  if (d === 0) return 'Cuadra'
  return `${d > 0 ? 'Sobra' : 'Falta'} ${dinero(Math.abs(d))}`
}

// "100×53 · 50×52 · cambio $12.00"
export function textoConteo({ conteo, cambio }) {
  const partes = DENOMINACIONES.filter((d) => Number(conteo?.[d])).map((d) => `${d}×${conteo[d]}`)
  if (Number(cambio)) partes.push(`cambio ${dinero(cambio)}`)
  return partes.join(' · ') || 'Sin billetes'
}

// Sobra dinero → depósito; falta → cargo. `hoy` = 'YYYY-MM-DD'.
export function movimientoDeDiferencia(diferencia, hoy) {
  const [a, m, d] = hoy.split('-')
  return { fecha: hoy, concepto: `DIFERENCIA ${d}/${m}/${a.slice(2)}`, tipo: diferencia > 0 ? 'deposito' : 'cargo', monto: Math.abs(diferencia).toFixed(2) }
}
