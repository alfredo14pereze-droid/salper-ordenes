import test from 'node:test'
import assert from 'node:assert/strict'
import { textoPdf, celdaPdf, columnasNumericas, anchosPdf, tramosPdf } from './reportePdf.js'

test('textoPdf deja acentos y cambia lo que Helvetica no tiene', () => {
  assert.equal(textoPdf('Año · Ñandú — “x” −5 → ✓ 👕'), 'Año · Ñandú — “x” -5 -> Sí ')
  assert.equal(textoPdf('é'), 'é')
})

test('celdas: vacío, número, fecha', () => {
  assert.equal(celdaPdf(null), '—')
  assert.equal(celdaPdf(0), '0')
  assert.equal(celdaPdf(1234.567), '1,234.57')
  assert.equal(celdaPdf(NaN), '—')
  assert.equal(celdaPdf(new Date(2026, 10, 30)), '30/11/2026')
})

test('columnas numéricas y anchos que suman 100%', () => {
  const filas = [['a', 1, null, '2'], ['b', null, null, 3]]
  assert.deepEqual(columnasNumericas(['a', 'b', 'c', 'd'], filas), [false, true, false, false])
  const total = anchosPdf(['Nombre', 'N'], [['x'.repeat(90), 1]]).reduce((t, a) => t + parseFloat(a), 0)
  assert.ok(Math.abs(total - 100) < 1e-9)
})

test('tramos: no pierde ni repite filas y conserva el formato de toda la tabla', () => {
  const filas = Array.from({ length: 7 }, (_, i) => [i === 6 ? 'texto' : i])
  const tramos = tramosPdf([{ titulo: 'A', columnas: ['x'], filas }, { titulo: 'B', columnas: ['y'], filas: [] }, { titulo: 'C', columnas: ['z'], filas: [[1]] }], 3)
  assert.deepEqual(tramos.map((t) => t.map((s) => [s.titulo, s.filas.length])),
    [[['A', 3]], [['A (continúa)', 3]], [['A (continúa)', 1], ['B', 0], ['C', 1]]])
  assert.deepEqual(tramos.flat().filter((s) => s.titulo.startsWith('A')).flatMap((s) => s.filas), filas)
  assert.deepEqual(tramos[0][0].numericas, [false])
})
