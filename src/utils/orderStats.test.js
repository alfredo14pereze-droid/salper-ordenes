import test from 'node:test'
import assert from 'node:assert/strict'
import { computeOrderStats } from './orderStats.js'

const orden = (id, creada, entrega) => ({ id, order_number: id, status: 'completado', created_at: creada, requested_delivery_date: entrega, order_type_key: 'escolar', estimated_production_days: 10 })
const hist = (creada, completada) => [{ status: 'en_confirmacion', changed_at: creada }, { status: 'completado', changed_at: completada }]

test('una orden con año 0026 no dispara los promedios y se reporta', () => {
  const orders = [orden('A', '2026-09-01T12:00:00Z', '2026-09-20'), orden('ESC-030', '0026-09-24T00:00:00Z', '2026-10-22')]
  const historyByOrder = { A: hist('2026-09-01T12:00:00Z', '2026-09-11T12:00:00Z'), 'ESC-030': hist('0026-09-24T00:00:00Z', '2026-10-29T19:00:00Z') }
  const s = computeOrderStats(orders, historyByOrder)
  assert.equal(s.totalCompleted, 1)
  assert.equal(s.avgProductionDays, 10)
  assert.equal(s.avgOverrunDays, 0)
  assert.ok(s.stageBreakdown.every((x) => x.avgDays === null || x.avgDays < 100))
  assert.deepEqual(s.conFechaImposible.map((o) => o.order_number), ['ESC-030'])
})

test('sin fechas raras, todo igual que antes', () => {
  const s = computeOrderStats([orden('A', '2026-09-01T12:00:00Z', '2026-09-20')], { A: hist('2026-09-01T12:00:00Z', '2026-09-11T12:00:00Z') })
  assert.deepEqual([s.totalCompleted, s.onTimePct, s.conFechaImposible.length], [1, 100, 0])
})
