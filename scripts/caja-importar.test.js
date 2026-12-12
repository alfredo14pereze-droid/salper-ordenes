// Datos inventados: el repo es público.
import test from 'node:test'
import assert from 'node:assert/strict'
import { analizar, centavos, fechaIso, generarSql, leerCsv } from './caja-importar.mjs'

const DEN = ['1000', '500', '200', '100', '50', '20', '10', '5', '2', '1', '0.5']
function csv(filas) {
  const lado = ['CAMBIO,0,0.00', ...DEN.map((d) => (d === '100' ? '100,2,200.00' : `${d},0,0.00`))]
  const n = Math.max(filas.length, lado.length)
  return ',FECHA,BENEFICIARIO,CARGOS,DEPOSITOS,SALDO,,Denominacion,Cantidad,Total\n'
    + Array.from({ length: n }, (_, i) => `${filas[i] || ',,,,,"1,349.50"'},,${lado[i] || ',,'}`).join('\n') + '\n,Total,,,,"1,349.50",,,,\n'
}
const BUENAS = [
  ',,SALDO INICIAL 01/OCT/2026,,,"1,000.00"',
  ',02/10/2026,"UNO, CON COMA",,500.00,"1,500.00"',
  ',"""",DOS,150.50,,"1,349.50"',
]

test('lee fechas repetidas, comas y relleno', () => {
  const r = analizar(leerCsv(csv(BUENAS)))
  assert.deepEqual(r.problemas, [])
  assert.deepEqual(r.movimientos.map((m) => [m.fecha, m.concepto, m.tipo, m.centavos, m.saldo]), [
    ['2026-10-01', 'SALDO INICIAL 01/OCT/2026', 'saldo_inicial', 100000, 100000],
    ['2026-10-02', 'UNO, CON COMA', 'deposito', 50000, 150000],
    ['2026-10-02', 'DOS', 'cargo', 15050, 134950],
  ])
  assert.equal(r.arqueo.total, 200)
})

test('reporta lo que no cuadra en vez de importarlo', () => {
  const motivo = (fila) => analizar(leerCsv(csv([...BUENAS, fila]))).problemas.map((p) => p.motivo).join('|')
  assert.match(motivo(',"""",MAL,10.00,,"1,000.00"'), /Saldo calculado 1339\.50/)
  assert.match(motivo(',"""",NADA,,,"1,349.50"'), /Sin cargo ni depósito/)
  assert.match(motivo(',"""",LOS DOS,1.00,1.00,"1,349.50"'), /cargo y depósito/)
  assert.match(motivo(',01/10/2026,ATRAS,1.00,,"1,348.50"'), /anterior a la de arriba/)
  assert.match(motivo(',31/02/2026,X,1.00,,"1,348.50"'), /Fecha que no entiendo/)
})

test('fechas y montos', () => {
  assert.equal(fechaIso('18/11/26'), '2026-11-18')
  assert.equal(fechaIso('9/1/2026'), '2026-01-09')
  assert.equal(fechaIso('2026-01-09'), null)
  assert.equal(centavos('12,345.60'), 1234560)
  assert.equal(centavos(''), null)
  assert.ok(Number.isNaN(centavos('1,23')))
})

test('el SQL escapa apóstrofos', () => {
  const r = analizar(leerCsv(csv([BUENAS[0], ",02/10/2026,D'ANGELO,,500.00,\"1,500.00\""])))
  assert.match(generarSql(r), /'D''ANGELO'/)
})
