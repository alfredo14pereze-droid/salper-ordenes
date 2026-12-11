import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolverPeriodo, inicioSemanaProduccion, fechaLocal, fechaHoraLocal } from './periodos.js'
import {
  ordenesATiempoPct,
  ordenesAtrasadasHoy,
  leadTimePromedioHoras,
  etapaCompletadas,
  etapaHorasPromedio,
  remisionesExactasPct,
  capturaProduccionATiempo,
  valorGeneradoSemana,
  mejoraVs4SemPct,
  frisaSkusBajoReorden,
  frisaSurtidosVencidosHoy,
} from './calculos.js'
import { CATALOGO, kpiPorCodigo } from './catalogo.js'
import { semaforo, puntaje, resumenColores } from './semaforo.js'
import { periodoDeAsignacion } from './periodos.js'

test('semana de producción: miércoles a martes', () => {
  assert.equal(inicioSemanaProduccion('2026-12-10'), '2026-12-09') // jueves → miércoles
  assert.equal(inicioSemanaProduccion('2026-12-09'), '2026-12-09')
  assert.equal(inicioSemanaProduccion('2026-12-08'), '2026-12-02') // martes → miércoles anterior
  const p = resolverPeriodo('semana_anterior', '2026-12-10')
  assert.deepEqual([p.desde, p.hasta], ['2026-12-02', '2026-12-08'])
  const m = resolverPeriodo('mes_anterior', '2026-01-15')
  assert.deepEqual([m.desde, m.hasta], ['2025-12-01', '2025-12-31'])
  assert.equal(resolverPeriodo('mes_actual', '2026-02-10').hasta, '2026-02-28')
})

test('fechas en hora de Torreón', () => {
  assert.equal(fechaLocal('2026-12-10T03:00:00Z'), '2026-12-09') // 9 pm del día anterior
  assert.equal(fechaHoraLocal('2026-12-10T17:00:00Z'), '2026-12-10 11:00')
})

const semana = resolverPeriodo('semana_actual', '2026-12-10') // 9–15 dic
const ordenes = [
  { id: 'a', order_number: 'ESC-1', requested_delivery_date: '2026-12-10', status: 'terminado', items: [{ sizes: [{ talla: 'M', cantidad: 5, cantidad_surtida: 5 }] }] },
  { id: 'b', order_number: 'ESC-2', requested_delivery_date: '2026-12-08', status: 'terminado', items: [{ sizes: [{ talla: 'M', cantidad: 5, cantidad_surtida: 4 }] }] },
  { id: 'c', order_number: 'ESC-3', requested_delivery_date: '2026-12-01', status: 'terminado', eliminada_en: '2026-12-10', items: [] },
  { id: 'd', order_number: 'ESC-4', requested_delivery_date: '2026-12-09', status: 'en_corte', items: [{ sizes: [{ talla: 'M', cantidad: 5 }] }] },
  { id: 'e', order_number: 'ESC-5', requested_delivery_date: '2026-12-01', status: 'confirmado', cancelled_at: '2026-12-01', items: [] },
]
const etapas = [
  // jueves 10 dic 10:00 y 12:00 locales
  { order_id: 'a', etapa: 'terminado', estado: 'completado', iniciado_en: '2026-12-10T15:00:00Z', completado_en: '2026-12-10T16:00:00Z' },
  { order_id: 'b', etapa: 'terminado', estado: 'completado', iniciado_en: '2026-12-10T17:00:00Z', completado_en: '2026-12-10T17:01:00Z' },
  { order_id: 'c', etapa: 'terminado', estado: 'completado', iniciado_en: '2026-12-10T15:00:00Z', completado_en: '2026-12-10T18:00:00Z' },
  { order_id: 'd', etapa: 'corte', estado: 'en_proceso', iniciado_en: '2026-12-10T15:00:00Z' },
]
const datos = {
  ordenes,
  etapas,
  // confirmadas el miércoles 9 a las 8:00 locales → 10 h + 2 h / 10 h + 3 h hábiles
  confirmaciones: new Map([
    ['a', '2026-12-09T14:00:00Z'],
    ['b', '2026-12-09T14:00:00Z'],
  ]),
}

test('órdenes a tiempo, atrasadas y lead time (sin eliminadas ni canceladas)', () => {
  const r = ordenesATiempoPct(datos, semana)
  assert.equal(r.valor, 50) // ESC-1 a tiempo, ESC-2 tarde; ESC-3 eliminada no cuenta
  assert.equal(ordenesAtrasadasHoy(datos, '2026-12-10').valor, 1) // ESC-4
  assert.equal(leadTimePromedioHoras(datos, semana).valor, (12 + 13 + 1 / 60) / 2)
  assert.equal(ordenesATiempoPct(datos, resolverPeriodo('semana_anterior', '2026-12-10')).valor, null)
})

test('por etapa: completadas y horas sin las de corrido', () => {
  assert.equal(etapaCompletadas(datos, semana, 'terminado').valor, 2)
  assert.equal(etapaCompletadas(datos, semana, 'corte').valor, null)
  assert.equal(etapaHorasPromedio(datos, semana, 'terminado').valor, 1) // ESC-2 de corrido (1 min)
})

test('remisiones exactas', () => {
  const r = remisionesExactasPct(datos, semana)
  assert.equal(r.valor, 50)
})

test('captura de producción a tiempo (filas de kpi_captura_semanas)', () => {
  const fila = { id: 's1', fecha_inicio: '2026-12-02', fecha_fin: '2026-12-08', importada: false, registros: 500, registros_tarde: 0, operadoras_con_registro: 28, operadoras_participan: 31 }
  const p = resolverPeriodo('semana_anterior', '2026-12-10')
  const d = (x) => ({ capturaSemanas: [{ ...fila, ...x }] })
  assert.equal(capturaProduccionATiempo(d({}), p, '2026-12-10 10:59').valor, null) // aún no llega el corte
  assert.equal(capturaProduccionATiempo(d({}), p, '2026-12-10 11:00').valor, 1) // 28 de 31 = 90.3%
  assert.equal(capturaProduccionATiempo(d({ registros_tarde: 1 }), p, '2026-12-11 08:00').valor, 0)
  assert.equal(capturaProduccionATiempo(d({ operadoras_con_registro: 27 }), p, '2026-12-11 08:00').valor, 0) // 87%
  assert.equal(capturaProduccionATiempo(d({ registros: 0, operadoras_con_registro: 0 }), p, '2026-12-11 08:00').valor, 0)
})

test('operadoras desde el ranking de Premios', () => {
  const semanas = [
    { id: 's1', fecha_inicio: '2026-11-18', fecha_fin: '2026-11-24' },
    { id: 's2', fecha_inicio: '2026-12-02', fecha_fin: '2026-12-08' },
  ]
  const rankings = new Map([
    ['s1', [{ operadora_id: 'x', valor_generado: 1000, mejora_pct: 10, base_semanas: 4 }]],
    ['s2', [{ operadora_id: 'x', valor_generado: 500, mejora_pct: -20, base_semanas: 4 }]],
  ])
  const d = { semanas, rankings }
  assert.equal(valorGeneradoSemana(d, resolverPeriodo('semana_anterior', '2026-12-10'), 'x').valor, 500)
  assert.equal(valorGeneradoSemana(d, resolverPeriodo('mes_actual', '2026-12-10'), 'x').valor, 500) // s1 terminó en noviembre
  assert.equal(mejoraVs4SemPct(d, resolverPeriodo('mes_anterior', '2026-12-10'), 'x').valor, 10)
  assert.equal(valorGeneradoSemana(d, resolverPeriodo('semana_actual', '2026-12-10'), 'x').valor, null)
})

test('Frisa', () => {
  const filas = [
    { clave: 'A', disponible: 2, niveles: { estado: 'critico', reorden: 5 } },
    { clave: 'B', disponible: 5, niveles: { estado: 'pedir', reorden: 5 } },
    { clave: 'C', disponible: 9, niveles: { estado: 'ok', reorden: 5 } },
  ]
  assert.equal(frisaSkusBajoReorden(filas).valor, 2)
  const surtidos = [
    { estado: 'pendiente', fecha_limite: '2026-12-09' },
    { estado: 'surtida', fecha_limite: '2026-12-10' },
    { estado: 'entregada', fecha_limite: '2026-12-01' },
  ]
  assert.equal(frisaSurtidosVencidosHoy(surtidos, '2026-12-10').valor, 1)
})

test('catálogo completo y bien formado', () => {
  const codigos = CATALOGO.map((k) => k.codigo)
  assert.equal(new Set(codigos).size, codigos.length)
  for (const k of CATALOGO) {
    assert.ok(k.nombre && k.descripcion && k.unidad, k.codigo)
    assert.ok(['mayor_mejor', 'menor_mejor'].includes(k.direccion), k.codigo)
    assert.ok(['semanal', 'mensual', 'actual'].includes(k.periodo_default), k.codigo)
    assert.equal(typeof k.calcular, 'function', k.codigo)
  }
  assert.equal(kpiPorCodigo('ordenes_a_tiempo_pct').direccion, 'mayor_mejor')
  assert.equal(kpiPorCodigo('no_existe'), null)
})

test('semáforo', () => {
  const mayor = { direccion: 'mayor_mejor' }
  const menor = { direccion: 'menor_mejor' }
  const a = { modo: 'meta', meta: 90, umbral_amarillo: 80 }
  assert.equal(semaforo(mayor, a, null).leyenda, 'Sin datos')
  assert.equal(semaforo(mayor, { modo: 'observacion', meta: 90 }, 95).leyenda, 'En observación')
  assert.equal(semaforo(mayor, { modo: 'meta' }, 95).leyenda, 'En observación') // sin meta
  assert.equal(semaforo(mayor, a, 90).color, 'verde')
  assert.equal(semaforo(mayor, a, 80).color, 'amarillo')
  assert.equal(semaforo(mayor, a, 79.9).color, 'rojo')
  const b = { modo: 'meta', meta: '24', umbral_amarillo: '40' } // numeric llega como texto
  assert.equal(semaforo(menor, b, 24).color, 'verde')
  assert.equal(semaforo(menor, b, 40).color, 'amarillo')
  assert.equal(semaforo(menor, b, 41).color, 'rojo')
  assert.equal(semaforo(menor, { modo: 'meta', meta: 0 }, 0).color, 'verde') // meta 0 sí es meta
  assert.equal(semaforo(menor, { modo: 'meta', meta: 0 }, 2).color, 'rojo') // sin umbral → rojo
  const ss = [semaforo(mayor, a, 95), semaforo(mayor, a, 85), semaforo(mayor, a, 10), semaforo(mayor, {}, 5), semaforo(mayor, a, null)]
  assert.equal(puntaje(ss), 50) // (100 + 50 + 0) / 3
  assert.equal(puntaje([semaforo(mayor, {}, 5)]), null) // "Sin metas definidas"
  assert.deepEqual(resumenColores(ss), { verde: 1, amarillo: 1, rojo: 1, observacion: 1, sinDatos: 1 })
})

test('periodo de una asignación', () => {
  assert.equal(periodoDeAsignacion({ periodo: 'semanal' }, 'actual', '2026-12-10').desde, '2026-12-09')
  assert.equal(periodoDeAsignacion({ periodo: 'semanal' }, 'anterior', '2026-12-10').desde, '2026-12-02')
  assert.equal(periodoDeAsignacion({ periodo: 'mensual' }, 'anterior', '2026-12-10').desde, '2026-11-01')
  assert.equal(periodoDeAsignacion({ periodo: 'actual' }, 'anterior', '2026-12-10').tipo, 'semanal')
})
