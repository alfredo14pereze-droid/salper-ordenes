import test from 'node:test'
import assert from 'node:assert/strict'
import { buscarEnTodo, MAX_POR_GRUPO } from './buscadorGlobal.js'

const datos = {
  ordenes: [
    { id: 1, order_number: 'ESC-0011', client_name: 'Domus', created_at: '2026-11-30', status: 'x' },
    { id: 2, order_number: 'ESC-001', client_name: 'Águilas', created_at: '2026-01-01', status: 'x', cancelled_at: '2026-02-01' },
  ],
  pendientes: [{ id: 3, folio: 'P-0015', cliente_nombre: 'Ana Domus', estado: 'y' }],
  colegio: [{ id: 4, folio: 'IT1', cliente_nombre: 'Domus Pérez' }],
}

test('agrupa por módulo con su liga', () => {
  const r = buscarEnTodo('domus', datos)
  assert.deepEqual(r.map((g) => g.id), ['ordenes', 'colegio', 'pendientes'])
  assert.deepEqual(r.map((g) => g.resultados[0].a), ['/orden/1', '/pedidos-colegio/4', '/pendientes/3'])
})

test('el folio exacto va primero aunque sea más viejo; cancelada se avisa', () => {
  const [g] = buscarEnTodo('esc001', datos)
  assert.deepEqual(g.resultados.map((x) => x.folio), ['ESC-001', 'ESC-0011'])
  assert.equal(g.resultados[0].detalle, 'Cancelada')
  assert.equal(buscarEnTodo('aguilas', datos)[0].resultados[0].folio, 'ESC-001')
})

test('un grupo sin datos (sin permiso) nunca sale; muy corto no busca', () => {
  assert.deepEqual(buscarEnTodo('domus', { ordenes: datos.ordenes }).map((g) => g.id), ['ordenes'])
  for (const q of ['', ' ', 'd', '--']) assert.deepEqual(buscarEnTodo(q, datos), [])
})

test('tope por grupo con el total real', () => {
  const ordenes = Array.from({ length: 20 }, (_, i) => ({ id: i, order_number: `ESC-${i}`, client_name: 'Domus' }))
  const [g] = buscarEnTodo('domus', { ordenes })
  assert.deepEqual([g.total, g.resultados.length], [20, MAX_POR_GRUPO])
})
