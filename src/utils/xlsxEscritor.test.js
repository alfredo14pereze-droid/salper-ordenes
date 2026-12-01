import test from 'node:test'
import assert from 'node:assert/strict'
import { escribirXlsx, nombresDeHojas, letraColumna, crc32 } from './xlsxEscritor.js'
import { leerXlsx, leerXlsxHojas } from './xlsxLector.js'
import { hojasDeReporte, reporteVacio, textoFiltros, nombreConFecha } from './reporte.js'

const leer = (bytes) => leerXlsxHojas(bytes.buffer)

test('escribe un libro y el lector regresa los mismos datos', async () => {
  const hojas = [
    { nombre: 'Órdenes', columnas: ['Folio', 'Cliente', 'Piezas', 'Total'], filas: [
      ['ESC-001', 'Colegio Echavarría & Niños <"Ñandú">', 12, 1234.56],
      ['IND-002', "O'Brien", 0, -3.5],
    ] },
    { nombre: 'Vacía', columnas: ['Nada'], filas: [] },
  ]
  const leidas = await leer(escribirXlsx({ hojas }))
  assert.deepEqual(leidas.map((h) => h.nombre), ['Órdenes', 'Vacía'])
  assert.deepEqual(leidas[0].filas, [hojas[0].columnas, ...hojas[0].filas])
  assert.deepEqual(leidas[1].filas, [['Nada']])
})

test('números como número, fechas dd/mm/aaaa, huecos vacíos y nada como fórmula', async () => {
  const bytes = escribirXlsx({ hojas: [{ nombre: 'x', columnas: ['a', 'b', 'c', 'd'], filas: [
    [5, '5', new Date(2026, 11, 1), true],
    [null, NaN, undefined, '=1+1'],
    ['007', '', 'fin', false],
  ] }] })
  const filas = await leerXlsx(bytes.buffer)
  assert.deepEqual(filas[1], [5, '5', '01/12/2026', 'Sí'])
  assert.deepEqual(filas[2], [null, null, null, '=1+1'])
  assert.deepEqual(filas[3], ['007', null, 'fin', 'No'])
  assert.ok(!new TextDecoder().decode(bytes).includes('<f>'))
})

test('conserva espacios, saltos de línea y emojis; quita lo que rompe el XML', async () => {
  const filas = await leerXlsx(escribirXlsx({ hojas: [{ nombre: 'x', columnas: ['a'], filas: [
    ['  con espacios  '], ['uno\ndos'], ['👕 ok'], ['a\u0000\u0008b\ud83dc'], ['&amp; literal'],
  ] }] }).buffer)
  assert.deepEqual(filas.slice(1).flat(), ['  con espacios  ', 'uno\ndos', '👕 ok', 'abc', '&amp; literal'])
})

test('más de 26 columnas y muchas filas', async () => {
  const columnas = Array.from({ length: 60 }, (_, i) => `C${i}`)
  const datos = Array.from({ length: 1500 }, (_, f) => columnas.map((_, c) => f * c))
  const filas = await leerXlsx(escribirXlsx({ hojas: [{ nombre: 'x', columnas, filas: datos }] }).buffer)
  assert.equal(filas.length, 1501)
  assert.deepEqual(filas[1500], datos[1499])
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(letraColumna), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA'])
})

test('encabezado con estilo, fila 1 congelada y anchos con tope', () => {
  const xml = new TextDecoder().decode(escribirXlsx({ hojas: [
    { nombre: 'x', columnas: ['a', 'b', 'c'], filas: [['x'.repeat(200), 1, 2]], anchos: [undefined, 33] },
  ] }))
  assert.match(xml, /<c r="A1" s="1"/)
  assert.match(xml, /ySplit="1"[^>]*state="frozen"/)
  assert.match(xml, /<col min="1" max="1" width="50"/)
  assert.match(xml, /<col min="2" max="2" width="33"/)
  assert.match(xml, /<col min="3" max="3" width="8"/)
})

test('nombres de hoja válidos y sin repetir', () => {
  const n = nombresDeHojas(['a/b:c', 'Resumen', 'RESUMEN', '', null, 'x'.repeat(40), 'x'.repeat(40), "'q'"])
  assert.deepEqual(n.slice(0, 5), ['a b c', 'Resumen', 'RESUMEN (2)', 'Hoja 4', 'Hoja 5'])
  assert.ok(n.every((x) => x.length <= 31 && !/[[\]:*?/\\]/.test(x)))
  assert.equal(new Set(n.map((x) => x.toLowerCase())).size, n.length)
  assert.equal(n.at(-1), 'q')
})

test('crc32 conocido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
})

test('reporte: una hoja por sección, Resumen si hay kpis y Filtros si hay subtítulo', () => {
  const rep = { titulo: 'R', subtitulo: 'Filtros: Tipo = Escolar', generado: new Date(2026, 11, 1),
    kpis: [{ etiqueta: 'Entregadas', valor: 8 }], secciones: [{ titulo: 'Por tipo', columnas: ['Tipo'], filas: [['Escolar']] }] }
  const hojas = hojasDeReporte(rep)
  assert.deepEqual(hojas.map((h) => h.nombre), ['Resumen', 'Por tipo', 'Filtros'])
  assert.deepEqual(hojas[0].filas, [['Entregadas', 8]])
  assert.equal(reporteVacio(rep), false)
  assert.equal(reporteVacio({ secciones: [{ filas: [] }, {}] }), true)
  assert.equal(reporteVacio({ kpis: [{ etiqueta: 'Órdenes', valor: 0 }], secciones: [{ filas: [] }] }), true)
  assert.equal(reporteVacio(null), true)
})

test('texto de filtros y nombre de archivo', () => {
  assert.equal(textoFiltros([['Tipo', 'Escolar'], ['Cliente', ''], ['Solo vencidas', true]]), 'Filtros: Tipo = Escolar · Solo vencidas')
  assert.equal(textoFiltros([['Tipo', '']]), undefined)
  assert.equal(nombreConFecha('Órdenes: a/b', new Date(2026, 11, 1)), 'Órdenes- a-b_2026-12-01')
})
