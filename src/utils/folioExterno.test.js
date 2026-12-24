import test from 'node:test'
import assert from 'node:assert/strict'
import { coincideFolioFrisa } from './folioExterno.js'
import { coincideBusquedaOrden } from './ordenesBusqueda.js'

test('coincideFolioFrisa busca por folio FR y folio externo', () => {
  const o = { order_number: 'FR-025', folio_externo: 'ORD 3310' }
  assert.equal(coincideFolioFrisa(o, 'ord3310'), true)
  assert.equal(coincideFolioFrisa(o, '3310'), true)
  assert.equal(coincideFolioFrisa(o, 'fr025'), true)
  assert.equal(coincideFolioFrisa(o, '9999'), false)
  assert.equal(coincideFolioFrisa({ order_number: 'FR-1' }, ''), true)
})

test('la búsqueda general también encuentra el folio externo de Frisa', () => {
  assert.equal(coincideBusquedaOrden({ order_number: 'FR-025', order_type_key: 'frisa', folio_externo: 'X-77' }, 'x77'), true)
  // las órdenes viejas no Frisa con folio_externo (V32) no cuentan
  assert.equal(coincideBusquedaOrden({ order_number: 'SUB-001', order_type_key: 'sublimacion', folio_externo: 'ORD3148' }, 'ord3148'), false)
})
