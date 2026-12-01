import test from 'node:test'
import assert from 'node:assert/strict'
import { seccionesOrdenes, seccionesProduccion, seccionesTiempos, seccionesCrm, todasLasSecciones } from './reportesEstadisticas.js'
import { hojasDeReporte } from './reporte.js'
import { escribirXlsx } from './xlsxEscritor.js'
import { leerXlsxHojas } from './xlsxLector.js'

const cuadra = (porId) => Object.values(porId).flat().forEach((s) => s.filas.forEach((f) => assert.equal(f.length, s.columnas.length, s.titulo)))

test('órdenes: de la estadística al Excel y de regreso', async () => {
  const stats = {
    totalCompleted: 8, onTimePct: 75, avgProductionDays: 9.5, avgOverrunDays: -1.2, activeCount: 3, maxStageAvgDays: 4,
    stageBreakdown: [{ label: 'Corte', avgDays: 4 }, { label: 'Bordado', avgDays: null }],
    typeBreakdown: [{ key: 'escolar', count: 8, onTimePct: 75, avgDays: 9.5 }],
    monthlyTrend: [{ label: 'nov 2026', count: 8, onTimePct: 75 }],
    overdueOrders: [{ order_number: 'ESC-001', client_name: 'Domus', order_type_key: 'escolar', requested_delivery_date: '2026-11-30' }],
  }
  const porId = seccionesOrdenes(stats, { etiquetaTipo: () => 'Escolar', diasAtraso: () => 1 })
  cuadra(porId)
  const orden = ['resumen', 'etapas', 'tipos', 'tendencia', 'atrasadas'].map((id) => ({ id }))
  const secciones = todasLasSecciones(porId, orden)
  const hojas = await leerXlsxHojas(escribirXlsx({ hojas: hojasDeReporte({ titulo: 'x', secciones }) }).buffer)
  assert.deepEqual(hojas.map((h) => h.nombre), ['Resumen', 'Tiempo promedio por etapa', 'Desglose por tipo de orden', 'Tendencia mensual', 'Órdenes atrasadas'])
  assert.deepEqual(hojas[2].filas[1], ['Escolar', 8, 75, 9.5])
  assert.deepEqual(hojas[3].filas, [['Mes', 'Entregadas', '% a tiempo'], ['nov 2026', 8, 75]])
  assert.deepEqual(hojas[4].filas[1], ['ESC-001', 'Domus', 'Escolar', '30/11/2026', 1])
})

const textos = { estado: (e) => e, origen: (o) => o, mejoraVs: () => 'vs promedio', base: () => 100 }

test('producción: montos en número aunque la base los mande como texto, y todo cuadra', () => {
  const sem = { fecha_inicio: '2026-11-18', fecha_fin: '2026-11-24', estado: 'aprobada', valor_total: '25000.50', premios_total: '3000', premios_pct: '12.04', premios_origen: 'preliminar', con_meta: 4, participantes: 30, vs_anterior_pct: null, vs_prom4_pct: '1.25' }
  const porId = seccionesProduccion({
    sel: sem, anterior: null, rango: [sem], info: { primer_nivel_meta: 900 }, conDestacados: true, textos,
    detalle: {
      dist: [{ desde: null, cantidad: 2 }, { desde: '900', bono: '50', cantidad: 3 }], prendas: [{ prenda: 'Playera', valor: '10.5' }],
      dest: { top_valor: [{ nombre: 'A', valor: '5' }], top_mejora: [{ nombre: 'A', mejora_pct: '24.71' }], rachas: [{ nombre: 'B', semanas: 3, valor: 1, promedio: 2 }] },
      ops: [{ criterio: 'piezas', pos: 1, folio: 5, prenda: 'P', operacion: 'O', piezas: '9', valor: '3' }], dias: [{ dia: 'mié', valor_prom: '1.234', piezas_prom: '2' }],
    },
  })
  cuadra(porId)
  assert.deepEqual(porId.tendencia[0].filas[0].slice(2), [25000.5, 3000, 'Sí'])
  assert.deepEqual(porId.destacados[1].filas[0], ['A', 24.7, 100, 'vs promedio'])
  assert.deepEqual(porId.dias[0].filas[0], ['mié', 1.23, 2])
})

test('producción: sin semana ni detalle no truena; con una operadora no hay destacados', () => {
  const porId = seccionesProduccion({ sel: null, rango: [], detalle: { dist: [], dest: null, prendas: [], ops: [], dias: [] }, conDestacados: false, textos })
  assert.ok(Object.values(porId).flat().every((s) => s.filas.length === 0))
})

test('tiempos: minutos como número y las 3 secciones', () => {
  const r = { clave: 'corte', terminadas: 2, medidas: 1, promedio: 30.4, mediana: 30, minimo: 30, maximo: 30, minutosPorPieza: 1.234 }
  const porId = seccionesTiempos({
    porEtapa: [r], porOperario: [r], etapa: (e) => e, operario: (o) => o, motivo: (m) => m,
    filas: [{ folio: 'ESC-1', cliente: 'X', etapa: 'corte', operarioId: 'p', inicioTexto: '', finTexto: 'hoy', minutos: null, piezas: 0, motivo: 'sin_inicio' }],
  })
  cuadra(porId)
  assert.deepEqual(porId.etapa[0].filas[0], ['corte', 2, 1, 30, 30, 30, 30, 1.23])
  assert.deepEqual(porId.detalle[0].filas[0].slice(6), [null, null, null, 'sin_inicio'])
})

test('CRM: tasas y montos en número; sin prospectos el embudo sale vacío', () => {
  const st = {
    total: 2, enProceso: 0, abiertos: 0, ganadoMonto: 100, ganados: 1, perdidos: 1, tasaCierre: 0.5, cotizados: 1, vencidos: 0, sinSeguimiento: 0,
    tasaGanadosCotizados: 1, tasaGanadosContactados: null, contestaron: 0, tasaRespuesta: 0, embudo: [{ label: 'Ganado', n: 1, monto: 100 }],
    semanas: [{ lunes: '2026-11-30', n: 3 }], porUsuario: [{ id: 'u', n: 1 }, { id: null, n: 2 }], motivos: [{ motivo: 'Precio', n: 1 }],
  }
  const porId = seccionesCrm(st, () => 'Ana')
  cuadra(porId)
  const cifra = (n) => porId.cifras[0].filas.find((f) => f[0] === n)[1]
  assert.equal(cifra('Tasa de cierre (%)'), 50)
  assert.equal(cifra('Ganados de contactados (%)'), null)
  assert.deepEqual(porId.personas[0].filas, [['Ana', 1], ['Sin registrar quién', 2]])
  assert.equal(porId.semanas[0].filas[0][0].getDate(), 30)
  assert.deepEqual(seccionesCrm({ ...st, total: 0 }, () => '').embudo[0].filas, [])
})
