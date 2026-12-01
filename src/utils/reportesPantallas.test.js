import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from './reportesPantallas.js'
import { hojasDeReporte } from './reporte.js'
import { escribirXlsx } from './xlsxEscritor.js'
import { leerXlsxHojas } from './xlsxLector.js'

const id = (x) => x
const orden = {
  order_number: 'ESC-001', client_name: 'Colegio Domus', order_type_key: 'escolar', status: 'terminado', created_at: '2026-11-01T18:00:00Z',
  requested_delivery_date: '2026-11-30', items: [{ garment: 'Polo', color: 'Azul', sizes: [{ talla: 'M', cantidad: 10 }] }], total_orden: 98765,
}
const prod = { nombre: 'CAMISA MEZCLILLA', clave: 'CLAVE-SECRETA', precio_compra: 98765 }
const pedido = { colegio_id: 'c', folio: 'IT1', cliente_nombre: 'Ana', cliente_telefono: '98765', fecha_pedido: '2026-11-30T18:00:00Z', subtotal: '1000.50', anticipo_monto: '500', colegio_pedido_abonos: [{ monto: '100.25' }] }

const REPORTES = {
  resumen: R.reporteResumen([{ clientName: 'Colegio Domus', orders: [orden], total: 10, nearestDelivery: '2026-11-30' }], { tipo: id, estado: id }),
  existencias: R.reporteExistencias({ seccionNombre: 'Tricio', subtitulo: 'Todas', modo: 'detallado', ubicaciones: [{ id: 'a', nombre: 'Bodega' }, { id: 'b', nombre: 'Tienda' }], filas: [{ prenda: 'Polo', talla: '10', porUbicacion: { a: 3 }, total: 3 }] }),
  conteos: R.reporteConteos([{ creado_en: '2026-11-30T18:00:00Z' }], () => ({ seccion: 'S', ubicacion: 'U' })),
  conteo: R.reporteConteo({}, [{ prenda: 'Polo', talla: 'M', sistema: 5, conteo: 3 }, { prenda: 'Polo', talla: 'L', sistema: 5, conteo: null }], { seccion: 'S', ubicacion: 'U' }),
  traspasos: R.reporteTraspasos([{ folio: 'T-0001', creado_en: '2026-11-30T18:00:00Z' }], id, []),
  movimientos: R.reporteMovimientosInventario([{ creado_en: '2026-11-30T18:00:00Z', talla: 'M', cantidad: 5 }, { creado_en: '2026-11-30T18:00:00Z', talla: 'M', cantidad: -2 }], { tipo: id, filtros: [] }),
  telas: R.reporteTelas([{ nombre: 'Piqué', inventario_actual: '10.5', comprometido: null, disponible: '-2' }]),
  operadoras: R.reporteOperadoras([{ numero_operadora: 1, nombre: 'Ana' }]),
  reglas: R.reporteReglas([{ tipo: 'meta', desde: '900', bono: '50', activa: true }], [{ key: 'meta', titulo: 'Bono por meta', desde: 'Desde ($)' }]),
  operaciones: R.reporteOperaciones([{ folio: 5, segundos: '12.5', activa: false }], []),
  ciclo: R.reporteFrisaCiclo('x', [{ producto: prod, disponible: 1, enProceso: 2, porEntrar: 3, diasAlcanza: null, estado: 'ok' }], id),
  taller: R.reporteFrisaOrdenes('x', [{ order: { order_number: 'FR-1' }, estado: 'por_entrar', piezas: 4 }], { producto: () => 'P', estado: id }),
  lisas: R.reporteFrisaLisas([{ lisa: { color: 'Roja', manga: 'MC', talla: 'M' }, stock: 50, aComprar: 7, porProducto: [{ nombre: 'A', piden: 3 }, { nombre: 'B', enProceso: 2 }] }], { todas: false, manga: id }),
  frisaMov: R.reporteFrisaMovimientos([{ en: '2026-11-30T18:00:00Z', producto: prod, motivo: 'm', cantidad: -4 }], []),
  faltan: R.reporteFrisaFaltan([{ producto: prod, pendiente: 5, disponible: 2, falta: 3 }]),
  frisaMicrosip: R.reporteFrisaMicrosip({ lineas: [{ producto: prod, codigo: 123, pagina: 1, microsip: 2, diferencia: -1 }, { producto: prod, diferencia: 0 }], sinLigar: [{ codigo: '9', nombre: 'X', existencia: 1 }] }, { archivo: 'a.xlsx', como: () => 'nombre' }),
  atrInv: R.reporteAtrInventario([{ producto: { id: 'p', nombre: 'Bata', color: 'Azul', con_bolsa: true }, porTalla: { M: 4 }, total: 4 }], ['S', 'M'], { 'p|M': 3 }, []),
  atrOcs: R.reporteAtrOcs([{ numero_oc: 19536, estado: 'abierta', pedido: 5 }], { estado: id, aviso: () => '', faltan: [{ producto: 'Bata', talla: 'M', pendiente: 5, existencia: 2, falta: 3 }], filtros: [] }),
  porFacturar: R.reporteAtrPorFacturar([{ numero_oc: '1', fecha: '2026-11-30T18:00:00Z', piezas: 3, lineas: [{ producto: 'Bata', talla: 'M', cantidad: 3 }] }]),
  porSubir: R.reporteAtrPorSubir([{ fila: { order_number: 'IND-1', piezas: 0 }, sinSurtido: true, pedidas: 12 }], [{ order_number: 'IND-2', subido_en: '2026-11-30T18:00:00Z', piezas: 5 }]),
  atrMicrosip: R.reporteAtrMicrosip([{ producto: { nombre: 'Bata' }, talla: 'M', microsip: 1, pagina: 2, diferencia: 1 }], [{ texto: 'X', cantidad: 2 }], []),
  pasadas: R.reporteOrdenesPasadas([orden], { tipo: id, filtros: [] }),
  control: R.reporteControlRapido([orden], () => 'Corte'),
  colegio: R.reportePedidosColegio([{ id: 'c', nombre: 'Tricio' }], () => [pedido]),
  pedidos: R.reportePedidos([{ folio: 'PED-1', total: '100', saldo: '50' }, { folio: 'PED-2', es_mostrador: true, total: 98765, saldo: 98765 }], []),
  proveedor: R.reportePedidosProveedor([{ proveedor: 'X', estado: 'pedido' }], id),
  revision: R.reporteRevision([{ lugar: 1, nombre: 'Ana', total_premio: '50' }], [{ operadora: 'Ana', filas: [{ fecha: '2026-11-30', piezas: 5, valor: '1.5' }] }], { filtros: [], kpis: [], base: () => 1, mejora: () => '+1%', comparado: () => '' }),
  consumos: R.reporteConsumos([{ prenda: 'Polo', tallas: null, consumo: '0.75', unidad: 'metro' }]),
  precision: R.reportePrecisionConsumos([{ prenda: 'Polo', renglones_comparados: '3', diferencia_pct_promedio: '12.34', alerta: true }]),
  crm: R.reporteProspectos([{ e: { nombre: 'E', estatus: 'nuevo' }, principal: null, proximo: null }], { estatus: id, responsable: () => 'Nadie', seguimiento: () => '', filtros: [] }),
  cotizaciones: R.reporteCotizacionesWeb([{ created_at: '2026-11-30T18:00:00Z', nombre: 'Ana', productos: null, estado: 'nueva' }], { estado: id, filtros: [] }),
  tareas: R.reporteTareasPorPersona([{ persona: { nombre: 'Ana' }, hechas: 1, pendientes: 2, vencidas: 0 }]),
}

test('hay una prueba por cada reporte exportado', () => {
  assert.equal(Object.keys(REPORTES).length, Object.keys(R).length)
})

for (const [nombre, rep] of Object.entries(REPORTES)) {
  test(`${nombre}: cuadra con sus columnas y llega igual al Excel`, async () => {
    for (const s of rep.secciones) {
      assert.ok(s.filas.length > 0, `${s.titulo} sin filas`)
      for (const f of s.filas) assert.equal(f.length, s.columnas.length, s.titulo)
    }
    const hojas = await leerXlsxHojas(escribirXlsx({ hojas: hojasDeReporte(rep) }).buffer)
    const esperadas = hojasDeReporte(rep)
    assert.deepEqual(hojas.map((h) => h.filas.length), esperadas.map((h) => h.filas.length + 1))
    const texto = JSON.stringify(hojas)
    assert.ok(!texto.includes('98765'), 'se coló un precio o teléfono')
    assert.ok(!texto.includes('CLAVE-SECRETA'), 'se coló la clave de Frisa')
  })
}

const filasDe = (n, i = 0) => REPORTES[n].secciones[i].filas

test('valores que importan', () => {
  assert.deepEqual(filasDe('conteo').map((f) => f.slice(2)), [[5, 3, -2], [5, null, null]])
  assert.deepEqual(filasDe('existencias')[0], ['Polo', 'T.10', 3, 0, 3])
  assert.deepEqual(filasDe('telas')[0].slice(2), [10.5, null, -2])
  assert.deepEqual(filasDe('colegio')[0], ['Tricio', 1, 1000.5, 500, 100.25, 400.25])
  assert.deepEqual(filasDe('colegio', 1)[0].slice(5), [1000.5, 500, 100.25, 400.25])
  assert.deepEqual(filasDe('pedidos')[1].slice(5), [null, null])
  assert.deepEqual(filasDe('atrInv')[0].slice(3), [0, 4, 4, 3])
  assert.equal(filasDe('porSubir')[0][1], 12)
  assert.deepEqual(REPORTES.movimientos.kpis.map((k) => k.valor), [2, 5, -2])
  assert.equal(filasDe('resumen', 1)[0][4].getDate(), 30)
})

test('playera lisa: stock y a comprar no se repiten por producto', () => {
  const suma = (c) => filasDe('lisas').reduce((t, f) => t + (f[c] || 0), 0)
  assert.equal(suma(3), 50)
  assert.equal(suma(8), 7)
})
