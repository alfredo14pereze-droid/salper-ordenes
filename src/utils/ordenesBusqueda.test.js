import test from 'node:test'
import assert from 'node:assert/strict'
import { coincideBusquedaOrden } from './ordenesBusqueda.js'
import { coincideFolio } from './buscarPorNombre.js'

const orden = { order_number: 'ESC-018', client_name: 'Águilas de Torreón', folios_externos: ['ORD0007'], order_type_key: 'escolar', folio_externo: 'VIEJO9' }

test('órdenes: folio de cualquier forma, sin acentos y en cualquier orden', () => {
  for (const q of ['', 'esc-018', 'esc 018', 'ESC018', 'ord 0007', '0007', 'aguilas', 'torreon aguilas', 'ÁGUILAS']) assert.equal(coincideBusquedaOrden(orden, q), true, q)
  for (const q of ['esc-019', 'domus', 'viejo9', 'aguilas domus']) assert.equal(coincideBusquedaOrden(orden, q), false, q)
})

test('órdenes: las prendas solo cuentan si se piden', () => {
  assert.equal(coincideBusquedaOrden(orden, 'polo'), false)
  assert.equal(coincideBusquedaOrden(orden, 'aguilas polo', ['Playera Polo']), true)
})

test('folio pegado o con separador', () => {
  for (const q of ['P-0015', 'p0015', 'p 0015', 'ana', 'nunez ana']) assert.equal(coincideFolio(q, ['P-0015'], 'Ana Núñez'), true, q)
  assert.equal(coincideFolio('p0016', ['P-0015'], 'Ana'), false)
  assert.equal(coincideFolio('---', ['P-0015']), true) // sin letras ni números = sin filtro
})
