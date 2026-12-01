import test from 'node:test'
import assert from 'node:assert/strict'
import { leerFiltros, escribirFiltros, enRango, diaLocal, textoRango } from './filtrosUrl.js'

test('lee solo los filtros pedidos', () => {
  assert.deepEqual(leerFiltros('?q=domus%20a&tipo=escolar&tab=oc', ['q', 'tipo', 'estado']), { q: 'domus a', tipo: 'escolar', estado: '' })
})

test('escribe sin tocar lo demás y borra los vacíos', () => {
  assert.equal(escribirFiltros('?tab=oc&q=x', { q: '', tipo: 'escolar' }), 'tab=oc&tipo=escolar')
  assert.equal(escribirFiltros('', { q: 'ñandú & co', solo: true }), 'q=%C3%B1and%C3%BA+%26+co&solo=1')
  assert.deepEqual(leerFiltros(`?${escribirFiltros('', { q: 'ñandú & co' })}`, ['q']), { q: 'ñandú & co' })
})

test('rango de fechas con extremos incluidos y sin fecha fuera', () => {
  assert.equal(enRango('2026-11-30', '2026-11-01', '2026-11-30'), true)
  assert.equal(enRango('2026-12-01', '', '2026-11-30'), false)
  assert.equal(enRango(null, '', ''), true)
  assert.equal(enRango(null, '2026-11-01', ''), false)
})

test('el día de un timestamp es el local, no el de UTC', () => {
  const tarde = new Date(2026, 10, 30, 20, 0)
  assert.equal(diaLocal(tarde.toISOString()), '2026-11-30')
  assert.equal(diaLocal('nada'), '')
})

test('texto del rango', () => {
  assert.equal(textoRango('2026-11-01', '2026-11-30'), 'Del 01/11/2026 al 30/11/2026')
  assert.equal(textoRango('', '2026-11-30'), 'Hasta el 30/11/2026')
  assert.equal(textoRango('', ''), '')
})
