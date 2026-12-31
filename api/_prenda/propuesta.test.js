// node --test api/_prenda/propuesta.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { REGLAS } from './reglas.js'
import { MAX_FOTOS_BASE64, catalogoPara, esquema, instrucciones, limpiarPropuesta, validarFotos } from './propuesta.js'

const op = (folio, prenda, activa = true) => ({ folio, prenda, parte: 'ENSAMBLE', operacion: `OP ${folio}`, activa })
const catalogo = [op(601, 'PANTS'), op(602, 'PANTS'), op(654, 'PANTS', false), op(404, 'PLAYERA'), op(435, 'CAMISOLA ABIERTA')]
const foto = { data: 'abc', mediaType: 'image/jpeg' }

test('fotos: cantidad, formato y peso', () => {
  assert.equal(validarFotos([foto]), null)
  assert.match(validarFotos([]), /Falta/)
  assert.match(validarFotos(undefined), /Falta/)
  assert.match(validarFotos(Array(5).fill(foto)), /máximo 4/)
  assert.match(validarFotos([{ ...foto, mediaType: 'image/heic' }]), /Formato/)
  assert.match(validarFotos([{ ...foto, data: 'x'.repeat(MAX_FOTOS_BASE64 + 1) }]), /pesan/)
})

test('catálogo: solo activas, de la prenda y las que comparte', () => {
  assert.deepEqual(catalogoPara(catalogo, 'PANTS').map((o) => o.folio), [601, 602])
  assert.deepEqual(catalogoPara(catalogo, 'CAMISOLA ABIERTA').map((o) => o.folio), [404, 435])
  assert.equal(catalogoPara(catalogo, null).length, 4)
})

test('instrucciones: sin folios inactivos en las reglas', () => {
  const t = instrucciones(catalogoPara(catalogo, 'PANTS'))
  assert.match(t, /Siempre lleva: 601, 602\n/)
  assert.doesNotMatch(t, /654/)
  assert.doesNotMatch(instrucciones([op(435, 'CAMISOLA ABIERTA')]), /Reglas del taller/)
  assert.deepEqual(esquema(catalogo).properties.prenda.enum, ['CAMISOLA ABIERTA', 'PANTS', 'PLAYERA'])
})

test('propuesta: quita folios inventados y repetidos, ordena', () => {
  const p = limpiarPropuesta(
    {
      prenda: 'PANTS',
      rasgos: [' Bolsa ', '', 3],
      operaciones: [
        { folio: 602, certeza: 'confirmar', motivo: ' no se ve ' },
        { folio: 601, certeza: 'segura', motivo: 'x' },
        { folio: 601, certeza: 'confirmar', motivo: '' },
        { folio: 9999, certeza: 'segura', motivo: '' },
      ],
      preguntas: ['a', 'b', 'c', 'd', 'e'],
    },
    catalogoPara(catalogo, null),
    null,
  )
  assert.deepEqual(p.operaciones, [
    { folio: 601, certeza: 'segura', motivo: '' },
    { folio: 602, certeza: 'confirmar', motivo: 'no se ve' },
  ])
  assert.deepEqual(p.rasgos, ['Bolsa'])
  assert.equal(p.preguntas.length, 4)
  assert.equal(p.conReglas, true)
})

test('propuesta: respuesta rara no truena y respeta la prenda elegida', () => {
  assert.deepEqual(limpiarPropuesta(null, catalogo, null), { prenda: null, rasgos: [], operaciones: [], preguntas: [], conReglas: false })
  assert.equal(limpiarPropuesta({ prenda: 'PLAYERA' }, catalogo, 'PANTS').prenda, 'PANTS')
})

test('reglas: sin folios repetidos dentro de una regla', () => {
  for (const { siempre, reglas } of Object.values(REGLAS)) {
    for (const l of [siempre, ...reglas.map((r) => r.folios)]) assert.equal(new Set(l).size, l.length)
  }
})
