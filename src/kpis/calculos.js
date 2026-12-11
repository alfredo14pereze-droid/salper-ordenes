import { calcularHorasHabiles } from '../utils/horasHabiles.js'
import { medirEtapa } from '../utils/tiemposEtapas.js'
import { enPeriodo, fechaLocal, fechaHoraLocal, sumarDias } from './periodos.js'

// KPIs — cálculos puros (sin red). Cada función recibe los datos ya leídos y
// el periodo (ver periodos.js) y regresa { valor, detalle }:
//   valor   = número, o null si en el periodo no hay datos ("Sin datos", nunca 0)
//   detalle = { texto, filas? } para revisar el número a mano.
// Las órdenes con soft-delete (eliminada_en) y las canceladas no cuentan nunca.

// ---------------------------------------------------------------------------
// Constantes configurables

// Captura de producción: la semana (mié–mar) debe quedar capturada antes del
// jueves siguiente a las 11:00 (el mismo cierre de Producción, V106)…
export const CORTE_CAPTURA = { diasDespuesDelFin: 2, hora: '11:00' }
// …y con producción de al menos este porcentaje de las operadoras activas que
// participan en premios (cada semana faltan 1–2 por ausencias).
export const COBERTURA_MINIMA_CAPTURA = 0.9

// ---------------------------------------------------------------------------
// Órdenes

export const ordenViva = (o) => !!o && !o.eliminada_en && !o.cancelled_at

function porId(ordenes) {
  const m = new Map()
  for (const o of ordenes || []) if (ordenViva(o)) m.set(o.id, o)
  return m
}

// Etapas completadas de órdenes vivas, con su orden pegada.
function etapasCompletadas(etapas, ordenes, etapa) {
  const vivas = porId(ordenes)
  return (etapas || [])
    .filter((e) => e.estado === 'completado' && e.completado_en && (!etapa || e.etapa === etapa) && vivas.has(e.order_id))
    .map((e) => ({ ...e, orden: vivas.get(e.order_id) }))
}

const folio = (o) => o?.order_number || '—'

// Órdenes "terminadas" en el periodo = su etapa Terminado se completó en el
// periodo (cuando queda "Lista para entregar"), no cuando se entrega.
function terminadasEnPeriodo(datos, periodo) {
  return etapasCompletadas(datos.etapas, datos.ordenes, 'terminado').filter((e) => enPeriodo(fechaLocal(e.completado_en), periodo))
}

export function ordenesATiempoPct(datos, periodo) {
  const filas = terminadasEnPeriodo(datos, periodo).map((e) => {
    const terminado = fechaLocal(e.completado_en)
    const entrega = e.orden.requested_delivery_date
    return { folio: folio(e.orden), cliente: e.orden.client_name, terminado, entrega, aTiempo: !!entrega && terminado <= entrega }
  })
  if (!filas.length) return { valor: null, detalle: { texto: 'Ninguna orden terminada en el periodo.' } }
  const a = filas.filter((f) => f.aTiempo).length
  return {
    valor: (a / filas.length) * 100,
    detalle: { texto: `${a} de ${filas.length} órdenes terminadas a tiempo.`, filas: filas.sort((x, y) => Number(x.aTiempo) - Number(y.aTiempo)) },
  }
}

// Foto de hoy: activas (ni "Lista para entregar" ni "Entregada") con la fecha
// de entrega ya vencida.
export function ordenesAtrasadasHoy(datos, hoy) {
  const filas = (datos.ordenes || [])
    .filter((o) => ordenViva(o) && !['terminado', 'completado'].includes(o.status) && o.requested_delivery_date && o.requested_delivery_date < hoy)
    .map((o) => ({ folio: folio(o), cliente: o.client_name, entrega: o.requested_delivery_date, estado: o.status }))
    .sort((a, b) => a.entrega.localeCompare(b.entrega))
  return { valor: filas.length, detalle: { texto: `${filas.length} órdenes activas con la fecha de entrega vencida.`, filas } }
}

// Horas hábiles desde el primer "confirmado" del historial hasta que se
// completó Terminado.
export function leadTimePromedioHoras(datos, periodo) {
  const filas = []
  let sinConfirmacion = 0
  for (const e of terminadasEnPeriodo(datos, periodo)) {
    const conf = datos.confirmaciones?.get(e.order_id)
    if (!conf || new Date(conf) > new Date(e.completado_en)) {
      sinConfirmacion += 1
      continue
    }
    filas.push({ folio: folio(e.orden), confirmada: fechaHoraLocal(conf), terminada: fechaHoraLocal(e.completado_en), horas: calcularHorasHabiles(conf, e.completado_en) / 60 })
  }
  if (!filas.length) return { valor: null, detalle: { texto: 'Ninguna orden terminada en el periodo con fecha de confirmación.' } }
  const prom = filas.reduce((s, f) => s + f.horas, 0) / filas.length
  const extra = sinConfirmacion ? ` (${sinConfirmacion} sin fecha de confirmación válida, fuera del promedio)` : ''
  return { valor: prom, detalle: { texto: `Promedio de ${filas.length} órdenes${extra}.`, filas: filas.sort((a, b) => b.horas - a.horas) } }
}

// ---------------------------------------------------------------------------
// Por etapa

function completadasDeEtapa(datos, periodo, etapa) {
  return etapasCompletadas(datos.etapas, datos.ordenes, etapa).filter((e) => enPeriodo(fechaLocal(e.completado_en), periodo))
}

export function etapaCompletadas(datos, periodo, etapa) {
  const lista = completadasDeEtapa(datos, periodo, etapa)
  if (!lista.length) return { valor: null, detalle: { texto: 'Ninguna etapa completada en el periodo.' } }
  return {
    valor: lista.length,
    detalle: { texto: `${lista.length} completadas.`, filas: lista.map((e) => ({ folio: folio(e.orden), completada: fechaHoraLocal(e.completado_en) })) },
  }
}

// Horas hábiles promedio entre Iniciar y Terminar (sin pausas), con la misma
// medición del reporte de tiempos (V139/V140): no entran las marcadas de
// corrido (< 2 min), sin inicio, todo fuera de horario o todo en pausa.
export function etapaHorasPromedio(datos, periodo, etapa) {
  const lista = completadasDeEtapa(datos, periodo, etapa)
  const filas = lista.map((e) => {
    const m = medirEtapa(e)
    return { folio: folio(e.orden), horas: m.minutos == null ? null : m.minutos / 60, motivo: m.motivo }
  })
  const medidas = filas.filter((f) => f.horas != null)
  if (!medidas.length) {
    const t = lista.length ? `${lista.length} completadas, pero ninguna con tiempo medible (marcadas de corrido o sin inicio).` : 'Ninguna etapa completada en el periodo.'
    return { valor: null, detalle: { texto: t, filas } }
  }
  const prom = medidas.reduce((s, f) => s + f.horas, 0) / medidas.length
  return { valor: prom, detalle: { texto: `Promedio de ${medidas.length} de ${lista.length} completadas (las demás no se pudieron medir).`, filas } }
}

// ---------------------------------------------------------------------------
// Terminado: remisiones exactas

function tallasDe(orden) {
  const out = []
  for (const it of Array.isArray(orden.items) ? orden.items : []) {
    for (const sz of Array.isArray(it?.sizes) ? it.sizes : []) if (sz && typeof sz === 'object') out.push(sz)
  }
  return out
}

const capturada = (sz) => sz.cantidad_surtida != null && sz.cantidad_surtida !== '' && !Number.isNaN(Number(sz.cantidad_surtida))

// Exacta = en TODAS sus tallas lo surtido es igual a lo pedido (ni faltantes
// ni sobrantes). Las órdenes sin la captura completa no entran (se cuentan aparte).
export function remisionesExactasPct(datos, periodo) {
  const filas = []
  let sinCaptura = 0
  for (const e of terminadasEnPeriodo(datos, periodo)) {
    const tallas = tallasDe(e.orden)
    if (!tallas.length || !tallas.every(capturada)) {
      sinCaptura += 1
      continue
    }
    const faltan = tallas.filter((t) => Number(t.cantidad_surtida) < Number(t.cantidad)).length
    const sobran = tallas.filter((t) => Number(t.cantidad_surtida) > Number(t.cantidad)).length
    filas.push({ folio: folio(e.orden), tallas: tallas.length, faltan, sobran, exacta: !faltan && !sobran })
  }
  const extra = sinCaptura ? ` ${sinCaptura} terminadas sin capturar lo surtido no cuentan.` : ''
  if (!filas.length) return { valor: null, detalle: { texto: `Ninguna orden terminada con lo surtido capturado.${extra}` } }
  const ex = filas.filter((f) => f.exacta).length
  return {
    valor: (ex / filas.length) * 100,
    detalle: { texto: `${ex} de ${filas.length} remisiones exactas.${extra}`, filas: filas.sort((a, b) => Number(a.exacta) - Number(b.exacta)), sinCaptura },
  }
}

// ---------------------------------------------------------------------------
// Producción (semanas mié–mar)

// Semanas del periodo: la que empieza en `desde` (semanal) o las que TERMINAN
// dentro del mes (mensual).
export function semanasDelPeriodo(semanas, periodo) {
  return (semanas || [])
    .filter((s) => (periodo.tipo === 'semanal' ? s.fecha_inicio === periodo.desde : enPeriodo(s.fecha_fin, periodo)))
    .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio))
}

export const corteDeSemana = (s) => `${sumarDias(s.fecha_fin, CORTE_CAPTURA.diasDespuesDelFin)} ${CORTE_CAPTURA.hora}`

// Una semana (fila de la función kpi_captura_semanas, sin montos): null si
// todavía no llega a su corte.
export function capturaDeSemana(s, ahora) {
  const corte = corteDeSemana(s)
  if (ahora < corte) return null
  const total = Number(s.operadoras_participan) || 0
  const con = Number(s.operadoras_con_registro) || 0
  const registros = Number(s.registros) || 0
  const tarde = Number(s.registros_tarde) || 0
  return {
    semana: `${s.fecha_inicio} – ${s.fecha_fin}`,
    corte,
    registros,
    tarde,
    operadoras: `${con} de ${total}`,
    aTiempo: registros > 0 && tarde === 0 && total > 0 && con / total >= COBERTURA_MINIMA_CAPTURA,
  }
}

// datos.capturaSemanas = filas de kpi_captura_semanas(dias, hora).
// Semanal: 1 o 0. Mensual: fracción de semanas a tiempo (0–1).
export function capturaProduccionATiempo(datos, periodo, ahora) {
  const filas = semanasDelPeriodo(datos.capturaSemanas, periodo)
    .filter((s) => !s.importada)
    .map((s) => capturaDeSemana(s, ahora))
    .filter(Boolean)
  if (!filas.length) return { valor: null, detalle: { texto: 'La semana todavía no llega a su corte (jueves 11:00) o no hay captura.' } }
  const ok = filas.filter((f) => f.aTiempo).length
  return {
    valor: periodo.tipo === 'semanal' ? ok : ok / filas.length,
    detalle: { texto: `${ok} de ${filas.length} semanas capturadas completas antes del corte.`, filas },
  }
}

// rankings: Map semana_id -> filas de prod_ranking_semana (la misma fuente que
// Premios: valor generado y % de mejora contra el promedio de 4 semanas).
function filasOperadora(datos, periodo, operadoraId) {
  return semanasDelPeriodo(datos.semanas, periodo)
    .map((s) => ({ semana: s, fila: (datos.rankings?.get(s.id) || []).find((r) => r.operadora_id === operadoraId) }))
    .filter((x) => x.fila)
}

// Semanal: el valor de la semana. Mensual: la suma de sus semanas.
export function valorGeneradoSemana(datos, periodo, operadoraId) {
  const filas = filasOperadora(datos, periodo, operadoraId)
  const conValor = filas.filter((x) => Number(x.fila.valor_generado) > 0)
  if (!conValor.length) return { valor: null, detalle: { texto: 'Sin producción capturada en el periodo.' } }
  const total = conValor.reduce((s, x) => s + Number(x.fila.valor_generado), 0)
  return {
    valor: total,
    detalle: {
      texto: periodo.tipo === 'semanal' ? 'Valor generado de la semana (el mismo de Premios).' : `Suma de ${conValor.length} semanas.`,
      filas: conValor.map((x) => ({ semana: x.semana.fecha_inicio, estado: x.semana.estado, valor: Number(x.fila.valor_generado), lugar: x.fila.lugar })),
    },
  }
}

// Semanal: la mejora de Premios. Mensual: el promedio de las mejoras semanales.
export function mejoraVs4SemPct(datos, periodo, operadoraId) {
  const filas = filasOperadora(datos, periodo, operadoraId).filter((x) => x.fila.mejora_pct != null)
  if (!filas.length) return { valor: null, detalle: { texto: 'Sin base para comparar (no hay semanas anteriores con producción) o sin producción.' } }
  const prom = filas.reduce((s, x) => s + Number(x.fila.mejora_pct), 0) / filas.length
  return {
    valor: prom,
    detalle: {
      texto: periodo.tipo === 'semanal' ? `Contra su promedio de ${filas[0].fila.base_semanas ?? '?'} semanas anteriores (regla de Premios).` : `Promedio de ${filas.length} semanas.`,
      filas: filas.map((x) => ({ semana: x.semana.fecha_inicio, mejora: Number(x.fila.mejora_pct), baseSemanas: x.fila.base_semanas })),
    },
  }
}

// ---------------------------------------------------------------------------
// Frisa

// filas = productos con `niveles` (conNiveles sobre el disponible, como Niveles).
export function frisaSkusBajoReorden(filas) {
  const lista = (filas || []).filter((p) => p.niveles && p.niveles.estado !== 'ok')
  if (!(filas || []).length) return { valor: null, detalle: { texto: 'Sin claves de Frisa.' } }
  return {
    valor: lista.length,
    detalle: {
      texto: `${lista.length} de ${filas.length} claves con el disponible en o debajo del punto de reorden.`,
      filas: lista.map((p) => ({ clave: p.clave, disponible: p.disponible ?? p.stock_actual, reorden: p.niveles.reorden, estado: p.niveles.estado === 'critico' ? 'CRÍTICO' : 'PEDIR' })),
    },
  }
}

// Órdenes de surtido sin entregar (pendiente o surtida) con la fecha límite vencida.
export function frisaSurtidosVencidosHoy(surtidos, hoy) {
  const lista = (surtidos || [])
    .filter((s) => ['pendiente', 'surtida'].includes(s.estado) && s.fecha_limite && s.fecha_limite < hoy)
    .map((s) => ({ oc: s.numero_oc, planta: s.planta, limite: s.fecha_limite, estado: s.estado }))
    .sort((a, b) => a.limite.localeCompare(b.limite))
  return { valor: lista.length, detalle: { texto: `${lista.length} órdenes de surtido vencidas sin entregar.`, filas: lista } }
}
