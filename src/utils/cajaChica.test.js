import test from 'node:test'
import assert from 'node:assert/strict'
import { conceptosUsados, conteoLimpio, diferenciaArqueo, filtrarMovimientos, leerCambio, leerMonto, movimientoDeDiferencia, textoConteo, textoDiferencia, totalContado, ordenarMovimientos, reporteCajaChica, saldoDisponible, totalesMovimientos } from './cajaChica.js'

const mov = (orden, fecha, concepto, tipo, monto, saldo) => ({ id: `m${orden}`, orden, fecha, concepto, tipo, monto, saldo })
const FILAS = [
  mov(9, '2026-10-19', 'SALDO INICIAL', 'saldo_inicial', 50000, 50000),
  mov(2, '2026-10-19', 'PROVEEDOR 12-18 OCT', 'cargo', 10250.5, 39749.5),
  mov(3, '2026-10-20', 'SOBRANTE 20-OCT', 'deposito', 0.1, 39749.6),
  mov(4, '2026-10-21', 'proveedor 19-25 OCT', 'cargo', 0.2, 39749.4),
  mov(5, '2026-10-21', 'PAPELERIA SUR', 'cargo', 100, 39649.4),
]

test('leerMonto acepta comas de miles y rechaza lo dudoso', () => {
  assert.equal(leerMonto('10,250.50'), 10250.5)
  assert.equal(leerMonto('$ 1200'), 1200)
  assert.equal(leerMonto('.5'), 0.5)
  for (const malo of ['', '0', '-5', '100,50', '1.234', 'abc', '.', '1,23,456', null]) assert.equal(leerMonto(malo), null, String(malo))
})

test('el orden es fecha, saldo inicial primero y luego captura', () => {
  assert.deepEqual(ordenarMovimientos([...FILAS].reverse()).map((m) => m.orden), [9, 2, 3, 4, 5])
})

test('los filtros no tocan el saldo de cada fila', () => {
  const f = filtrarMovimientos(FILAS, { q: 'proveedor', desde: '2026-10-20', hasta: '' })
  assert.deepEqual(f, [FILAS[3]])
  assert.equal(saldoDisponible(FILAS), 39649.4)
  assert.equal(saldoDisponible([]), 0)
})

test('totales sin contar el saldo inicial como depósito', () => {
  assert.deepEqual(totalesMovimientos(FILAS), { cargos: 10350.7, depositos: 0.1 })
})

test('sugerencias sin fechas ni números, las más usadas primero', () => {
  assert.deepEqual(conceptosUsados(FILAS), ['proveedor', 'PAPELERIA SUR', 'SOBRANTE'])
  assert.deepEqual(conceptosUsados([mov(1, '2026-10-19', '#101 VARIOS', 'cargo', 1, 1)]), ['#101 VARIOS'])
})

test('Excel con las columnas del Sheet', () => {
  const { columnas, filas } = reporteCajaChica(FILAS).secciones[0]
  assert.deepEqual(columnas, ['FECHA', 'BENEFICIARIO', 'CARGOS', 'DEPOSITOS', 'SALDO'])
  assert.deepEqual(filas[0].slice(1), ['SALDO INICIAL', null, null, 50000])
  assert.deepEqual(filas[1].slice(1), ['PROVEEDOR 12-18 OCT', 10250.5, null, 39749.5])
})

test('arqueo: total, diferencia y textos', () => {
  const conteo = conteoLimpio({ 100: '3', 20: '2', 0.5: '3', 5: '' })
  assert.equal(conteo['1000'], 0)
  assert.equal(totalContado(conteo, 0.1), 341.6)
  assert.equal(diferenciaArqueo(341.6, 341.5), 0.1)
  assert.equal(textoDiferencia(0), 'Cuadra')
  assert.equal(textoDiferencia(-2), 'Falta $2.00')
  assert.equal(textoDiferencia(0.1), 'Sobra $0.10')
  assert.equal(textoConteo({ conteo, cambio: 0.1 }), '100×3 · 20×2 · 0.5×3 · cambio $0.10')
})

test('CAMBIO puede ir vacío o en cero, pero no con letras', () => {
  for (const v of ['', '0', '0.00', null]) assert.equal(leerCambio(v), 0)
  assert.equal(leerCambio('1,200.50'), 1200.5)
  assert.equal(leerCambio('abc'), null)
})

test('la diferencia se vuelve depósito si sobra y cargo si falta', () => {
  assert.deepEqual(movimientoDeDiferencia(2, '2026-12-05'), { fecha: '2026-12-05', concepto: 'DIFERENCIA 05/12/26', tipo: 'deposito', monto: '2.00' })
  assert.equal(movimientoDeDiferencia(-0.5, '2026-12-05').tipo, 'cargo')
})
