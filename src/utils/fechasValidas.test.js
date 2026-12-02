import test from 'node:test'
import assert from 'node:assert/strict'
import { errorFecha, fechaImposible } from './fechasValidas.js'

test('formulario: año de 2 dígitos rechazado, vacío y normal pasan', () => {
  assert.equal(errorFecha('', 'x'), null)
  assert.equal(errorFecha('2026-09-24', 'x'), null)
  for (const f of ['0026-09-24', '1926-09-24', '20261-01-01', '2026-9-1']) assert.match(errorFecha(f, 'fecha de creación'), /4 números/, f)
})

test('estadísticas: detecta el año 26 en fecha o timestamp', () => {
  assert.equal(fechaImposible('0026-09-24 00:00:00+00'), true)
  assert.equal(fechaImposible('0026-09-24T00:00:00Z'), true)
  assert.equal(fechaImposible('2026-09-24T00:00:00Z'), false)
  assert.equal(fechaImposible(null), false)
})
