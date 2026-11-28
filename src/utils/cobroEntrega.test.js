import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  pesos, montoValido, sumaPagos, estadoPagos, pagosParaEnviar, casoCobro, soloCredito, fechaEnDias,
  problemaAlConfirmar, etiquetaMetodo,
} from './cobroEntrega.js'

test('pesos con formato $1,250.00', () => {
  assert.equal(pesos(1250), '$1,250.00')
  assert.equal(pesos('99.5'), '$99.50')
  assert.equal(pesos(null), '$0.00')
})

test('montos válidos', () => {
  assert.ok(montoValido('100'))
  assert.ok(montoValido('1,250.50'))
  assert.ok(!montoValido('0'))
  assert.ok(!montoValido('-5'))
  assert.ok(!montoValido('1.234'))
  assert.ok(!montoValido(''))
})

test('suma y estado de pagos mixtos sin errores de punto flotante', () => {
  const filas = [{ metodo: 'efectivo', monto: '600.10' }, { metodo: 'transferencia', monto: '499.90' }]
  assert.equal(sumaPagos(filas), 1100)
  assert.deepEqual(estadoPagos(1100, filas), { suma: 1100, faltan: 0, sobran: 0, exacto: true, invalidas: 0 })
  assert.equal(estadoPagos(1200, filas).faltan, 100)
  assert.equal(estadoPagos(1000, filas).sobran, 100)
  assert.equal(estadoPagos(100, [{ metodo: 'tarjeta', monto: '100' }]).invalidas, 1)
})

test('pagos para enviar: quita filas vacías y limpia referencia', () => {
  assert.deepEqual(
    pagosParaEnviar([{ metodo: 'cheque', monto: '1,000', referencia: ' CH 4 ' }, { metodo: 'efectivo', monto: '', referencia: '' }]),
    [{ metodo: 'cheque', monto: 1000, referencia: 'CH 4' }],
  )
})

test('caso del modal', () => {
  assert.equal(casoCobro({ caso: 'sin_cobro', resto: 0 }), 'sin_cobro')
  assert.equal(casoCobro({ caso: 'cobro', resto: 0 }), 'pagada')
  assert.equal(casoCobro({ caso: 'cobro', resto: 10 }), 'cobrar')
  assert.equal(casoCobro({ caso: 'cobro', resto: 0, bloqueo: 'Falta precio' }), 'cobrar')
  assert.ok(soloCredito({ total_incompleto: true }))
})

test('atajos de fecha', () => {
  assert.equal(fechaEnDias(30, new Date(2026, 10, 28)), '2026-12-28')
  assert.equal(fechaEnDias(60, new Date(2026, 10, 28)), '2027-01-27')
})

test('validación antes de confirmar', () => {
  const c = { caso: 'cobro', resto: 1100 }
  assert.equal(problemaAlConfirmar(c, 'liquidar', [{ metodo: 'efectivo', monto: '1100' }]), null)
  assert.match(problemaAlConfirmar(c, 'liquidar', [{ metodo: 'efectivo', monto: '1000' }]), /Faltan \$100\.00/)
  assert.match(problemaAlConfirmar(c, 'liquidar', [{ metodo: 'efectivo', monto: '1200' }]), /sobran \$100\.00/)
  assert.equal(problemaAlConfirmar(c, 'credito', []), null)
  assert.equal(problemaAlConfirmar(c, 'credito', [{ metodo: 'efectivo', monto: '400' }]), null)
  assert.match(problemaAlConfirmar(c, 'credito', [{ metodo: 'efectivo', monto: '1100' }]), /Liquidar ahora/)
  assert.match(problemaAlConfirmar({ ...c, bloqueo: 'x' }, 'liquidar', [{ metodo: 'efectivo', monto: '1100' }]), /crédito/)
  assert.equal(problemaAlConfirmar({ caso: 'cobro', resto: 0 }, null, []), null)
})

test('etiquetas de método (incluye tarjeta vieja)', () => {
  assert.equal(etiquetaMetodo('tarjeta'), 'Tarjeta')
  assert.equal(etiquetaMetodo('tarjeta_debito'), 'Tarjeta de débito')
})
