// node --test src/utils/prendas.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { resumenCantidades } from './prendas.js'

test('una sola prenda', () => {
  assert.deepEqual(resumenCantidades({ items: [{ garment: 'Playera', sizes: [{ talla: 'M', cantidad: '10' }, { talla: 'G', cantidad: 5 }] }] }), {
    total: 15,
    porPrenda: [{ nombre: 'Playera', piezas: 15 }],
  })
})

test('varias prendas: total por prenda y total general, agrupando nombres repetidos', () => {
  const order = {
    items: [
      { garment: 'Playera', color: 'Azul', sizes: [{ talla: 'M', cantidad: 10 }] },
      { garment: 'Short', sizes: [{ talla: 'CH', cantidad: '5' }, { talla: 'G', cantidad: 2 }] },
      { garment: 'playera ', color: 'Blanca', sizes: [{ talla: 'S', cantidad: 20 }] },
    ],
  }
  assert.deepEqual(resumenCantidades(order), {
    total: 37,
    porPrenda: [{ nombre: 'Playera', piezas: 30 }, { nombre: 'Short', piezas: 7 }],
  })
})

test('datos raros o vacíos no rompen', () => {
  assert.equal(resumenCantidades({}), null)
  assert.equal(resumenCantidades({ items: [null, { garment: 'X', sizes: [null, { cantidad: '' }] }] }), null)
  assert.equal(resumenCantidades({ items: [{ sizes: [{ talla: 'M', cantidad: 4 }] }] }).porPrenda[0].nombre, 'Prenda')
})
