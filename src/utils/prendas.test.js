// node --test src/utils/prendas.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { resumenCantidades } from './prendas.js'

test('una sola prenda: solo el total', () => {
  assert.equal(resumenCantidades({ items: [{ garment: 'Playera', sizes: [{ talla: 'M', cantidad: '10' }, { talla: 'G', cantidad: 5 }] }] }), '15 pzas')
})

test('varias prendas: total por prenda y total general, agrupando nombres repetidos', () => {
  const order = {
    items: [
      { garment: 'Playera', color: 'Azul', sizes: [{ talla: 'M', cantidad: 10 }] },
      { garment: 'Short', sizes: [{ talla: 'CH', cantidad: '5' }, { talla: 'G', cantidad: 2 }] },
      { garment: 'playera ', color: 'Blanca', sizes: [{ talla: 'S', cantidad: 20 }] },
    ],
  }
  assert.equal(resumenCantidades(order), 'Playera 30 · Short 7 · Total 37 pzas')
})

test('datos raros o vacíos no rompen', () => {
  assert.equal(resumenCantidades({}), '')
  assert.equal(resumenCantidades({ items: [null, { garment: 'X', sizes: [null, { cantidad: '' }] }] }), '')
  assert.equal(resumenCantidades({ items: [{ sizes: [{ talla: 'M', cantidad: 4 }] }] }), '4 pzas')
})
