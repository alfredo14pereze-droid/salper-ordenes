// Reportes (formato de utils/reporte.js) de las listas y resúmenes de cada
// pantalla. Reciben lo que la pantalla YA tiene y muestra (filtrado), y sacan
// solo las columnas que su rol ya ve ahí: no agregues columnas que la pantalla
// no enseña (precios, bonos, teléfonos…).
import { crearReporte, fechaCelda, horaTexto, numeroCelda } from './reporte.js'
import { nombreFrisa } from './frisaColores.js'
import { formatTalla } from './inventarioTallas.js'
import { calcSaldo } from './pedidosColegio.js'
import { piezasDeOrden, prendasDeOrden } from './reportePendientes.js'

const siNo = (v) => (v ? 'Sí' : 'No')
const suma = (filas, f) => filas.reduce((t, x) => t + (Number(f(x)) || 0), 0)

// --- Órdenes ---

const textoPrendas = (o) => prendasDeOrden(o).map((p) => (p.tallas ? `${p.nombre}: ${p.tallas}` : p.nombre)).join(' | ')

export function reporteResumen(grupos, { tipo, estado }) {
  const ordenes = grupos.flatMap((g) => g.orders.map((o) => ({ cliente: g.clientName, o })))
  return crearReporte('Resumen: pendientes por cliente', [
    {
      titulo: 'Por cliente',
      columnas: ['Cliente', 'Órdenes', 'Piezas', 'Entrega más próxima'],
      filas: grupos.map((g) => [g.clientName, g.orders.length, g.total, fechaCelda(g.nearestDelivery)]),
    },
    {
      titulo: 'Órdenes pendientes',
      columnas: ['Cliente', 'Folio', 'Tipo', 'Estado', 'Entrega', 'Piezas', 'Prendas'],
      filas: ordenes.map(({ cliente, o }) => [
        cliente, o.order_number, tipo(o.order_type_key), estado(o.status), fechaCelda(o.requested_delivery_date), piezasDeOrden(o), textoPrendas(o),
      ]),
    },
  ])
}

// --- Inventario ---

export function reporteExistencias({ seccionNombre, subtitulo, filas, modo, ubicaciones, ubicacionSeleccionada }) {
  const en = (u) => ({ titulo: u.nombre, valor: (f) => f.porUbicacion[u.id] ?? 0 })
  const total = { titulo: 'Total', valor: (f) => f.total }
  const cols = modo === 'ubicacion' ? [en(ubicacionSeleccionada)] : modo === 'detallado' ? [...ubicaciones.map(en), total] : [total]
  return crearReporte(`Reporte de inventario: ${seccionNombre}`, [{
    titulo: 'Existencias',
    columnas: ['Prenda', 'Talla', ...cols.map((c) => c.titulo)],
    filas: filas.map((f) => [f.prenda, formatTalla(f.talla), ...cols.map((c) => c.valor(f))]),
  }], { filtros: [['Prendas', subtitulo]] })
}

export function reporteConteos(conteos, nombresDe, filtros = []) {
  return crearReporte('Conteos físicos de inventario', [{
    titulo: 'Conteos',
    columnas: ['Fecha', 'Sección', 'Ubicación', 'Lo creó', 'Estado', 'Confirmado el'],
    filas: conteos.map((c) => {
      const { seccion, ubicacion } = nombresDe(c)
      return [fechaCelda(c.creado_en), seccion, ubicacion, c.creado_por_nombre || '', c.confirmado_en ? 'Confirmado' : 'Pendiente de capturar', fechaCelda(c.confirmado_en)]
    }),
  }], { filtros })
}

export function reporteConteo(conteo, lineas, { seccion, ubicacion }) {
  return crearReporte(`Conteo: ${seccion}, ${ubicacion}`, [{
    titulo: 'Conteo',
    columnas: ['Prenda', 'Talla', 'Sistema', 'Conteo', 'Diferencia'],
    filas: lineas.map((l) => {
      const sistema = numeroCelda(l.sistema)
      const contado = numeroCelda(l.conteo)
      return [l.prenda, formatTalla(l.talla), sistema, contado, contado === null || sistema === null ? null : contado - sistema]
    }),
  }])
}

export function reporteTraspasos(traspasos, ubicacion, filtros) {
  return crearReporte('Traspasos de inventario', [{
    titulo: 'Traspasos',
    columnas: ['Folio', 'Fecha', 'Origen', 'Destino', 'Lo hizo', 'Nota'],
    filas: traspasos.map((t) => [t.folio, fechaCelda(t.creado_en), ubicacion(t.origen_id), ubicacion(t.destino_id), t.creado_por_nombre || '', t.nota || '']),
  }], { filtros })
}

export function reporteMovimientosInventario(filas, { tipo, filtros }) {
  return crearReporte('Movimientos de inventario', [{
    titulo: 'Movimientos',
    columnas: ['Fecha', 'Hora', 'Prenda', 'Talla', 'Sección', 'Ubicación', 'Tipo', 'Cantidad', 'Motivo', 'Nota', 'Traspaso', 'Usuario'],
    filas: filas.map((f) => [
      fechaCelda(f.creado_en), horaTexto(f.creado_en), f.prenda, formatTalla(f.talla), f.seccion, f.ubicacion,
      tipo(f.tipo), numeroCelda(f.cantidad), f.motivo, f.nota || '', f.traspaso_folio || '', f.usuario || 'Sistema',
    ]),
  }], {
    filtros,
    kpis: [
      { etiqueta: 'Movimientos', valor: filas.length },
      { etiqueta: 'Entradas (piezas)', valor: suma(filas.filter((f) => f.cantidad > 0), (f) => f.cantidad) },
      { etiqueta: 'Salidas (piezas)', valor: suma(filas.filter((f) => f.cantidad < 0), (f) => f.cantidad) },
    ],
  })
}

export function reporteTelas(inventario, filtros = []) {
  return crearReporte('Inventario de tela', [{
    titulo: 'Inventario de tela',
    columnas: ['Tela', 'Unidad', 'Inventario actual', 'Comprometido', 'Disponible'],
    filas: inventario.map((t) => [t.nombre, t.unidad || '', numeroCelda(t.inventario_actual), numeroCelda(t.comprometido), numeroCelda(t.disponible)]),
  }], { filtros })
}

// --- Producción (catálogos) ---

export function reporteOperadoras(lista) {
  return crearReporte('Operadoras', [{
    titulo: 'Operadoras',
    columnas: ['Núm.', 'Nombre', 'Folio', 'Puesto', 'Participa en bonos', 'Activa'],
    filas: lista.map((o) => [o.numero_operadora, o.nombre, o.folio_empleado, o.puesto || '', siNo(o.participa_bonos), siNo(o.activo)]),
  }])
}

export function reporteReglas(reglas, tipos) {
  return crearReporte('Reglas de premios', tipos.map((t) => ({
    titulo: t.titulo,
    columnas: [t.desde, 'Bono ($)', 'Activa'],
    filas: reglas.filter((r) => r.tipo === t.key).sort((a, b) => Number(a.desde) - Number(b.desde))
      .map((r) => [numeroCelda(r.desde), numeroCelda(r.bono), siNo(r.activa)]),
  })))
}

export function reporteOperaciones(ops, filtros) {
  return crearReporte('Operaciones', [{
    titulo: 'Operaciones',
    columnas: ['Folio', 'Prenda', 'Parte', 'Operación', 'Segundos', 'Estado'],
    filas: ops.map((o) => [o.folio, o.prenda, o.parte, o.operacion, numeroCelda(o.segundos), o.activa ? 'Activa' : 'Inactiva']),
  }], { filtros })
}

// --- Frisa (los productos van con su nombre para mostrar, sin clave; nunca precios) ---

export function reporteFrisaCiclo(titulo, lista, estado) {
  return crearReporte(`Frisa restock: ${titulo}`, [{
    titulo: 'Restock',
    columnas: ['Producto', 'Hay', 'Viene', 'Alcanza para (días)', 'Estado', 'Pedir'],
    filas: lista.map((f) => [nombreFrisa(f.producto.nombre), f.disponible, f.enProceso + f.porEntrar, numeroCelda(f.diasAlcanza), estado(f.estado), f.aPedir || 0]),
  }])
}

export function reporteFrisaOrdenes(titulo, filas, { producto, estado }) {
  return crearReporte(`Frisa restock: ${titulo}`, [{
    titulo: 'Órdenes de taller',
    columnas: ['Folio', 'Folio externo', 'Producto', 'Estado', 'Piezas', 'Recibidas', 'Entrega'],
    filas: filas.map((f) => [f.order?.order_number || '', f.order?.folio_externo || '', producto(f), estado(f.estado), f.piezas, f.recibidas || 0, fechaCelda(f.order?.requested_delivery_date)]),
  }])
}

// Como en pantalla: un renglón por producto que usa la lisa; el stock y lo que
// hay que comprar van solo en el primero, para que la suma no los repita.
export function reporteFrisaLisas(lisas, { todas, manga }) {
  return crearReporte('Frisa: playera lisa', [{
    titulo: 'Playera lisa',
    columnas: ['Color', 'Manga', 'Talla', 'Stock (anaquel)', 'Para', 'En proceso', 'Piden', 'Total', 'A comprar'],
    filas: lisas.flatMap((f) => {
      const productos = (f.porProducto || []).filter((p) => todas || p.enProceso || p.piden)
      return (productos.length ? productos : [null]).map((p, i) => [
        f.lisa.color, manga(f.lisa.manga), f.lisa.talla, i === 0 ? f.stock : null,
        p ? [p.reflejante, p.nombre].filter(Boolean).join(', ') : '',
        p?.enProceso || 0, p?.piden || 0, (p?.enProceso || 0) + (p?.piden || 0), i === 0 ? f.aComprar || 0 : null,
      ])
    }),
  }])
}

export function reporteFrisaMovimientos(lista, filtros) {
  return crearReporte('Frisa: movimientos', [{
    titulo: 'Movimientos',
    columnas: ['Fecha', 'Hora', 'Producto', 'Motivo', 'Cantidad', 'Por qué / referencia', 'Notas', 'Quién'],
    filas: lista.map((m) => [
      fechaCelda(m.en), horaTexto(m.en), m.producto ? nombreFrisa(m.producto.nombre) : m.nombre, m.motivo, numeroCelda(m.cantidad), m.detalle || '', m.notas || '', m.quien || '',
    ]),
  }], {
    filtros,
    kpis: [
      { etiqueta: 'Movimientos', valor: lista.length },
      { etiqueta: 'Entradas (piezas)', valor: suma(lista.filter((m) => m.cantidad > 0), (m) => m.cantidad) },
      { etiqueta: 'Salidas (piezas)', valor: suma(lista.filter((m) => m.cantidad < 0), (m) => m.cantidad) },
    ],
  })
}

export function reporteFrisaFaltan(faltan) {
  return crearReporte('Frisa: lo que falta para surtir', [{
    titulo: 'Lo que falta',
    columnas: ['Producto', 'Piden', 'Disponible', 'Falta'],
    filas: faltan.map((c) => [nombreFrisa(c.producto.nombre), c.pendiente, c.disponible, c.falta]),
  }])
}

export function reporteFrisaMicrosip(comparacion, { archivo, como }) {
  return crearReporte('Frisa: revisión Microsip', [
    {
      titulo: 'Diferencias',
      columnas: ['Producto', 'Artículo Microsip', 'Página', 'Microsip', 'Diferencia', 'Ligada'],
      filas: comparacion.lineas.filter((l) => l.diferencia !== 0)
        .map((l) => [nombreFrisa(l.producto.nombre), String(l.codigo ?? ''), l.pagina, l.microsip, l.diferencia, como(l.como)]),
    },
    {
      titulo: 'Sin ligar',
      columnas: ['Artículo Microsip', 'Nombre', 'Existencia'],
      filas: comparacion.sinLigar.map((a) => [String(a.codigo ?? ''), nombreFrisa(a.nombre), a.existencia]),
    },
  ], { filtros: [['Archivo', archivo]] })
}

// --- ATR ---

const bolsa = (conBolsa) => conBolsa == null ? '' : (conBolsa ? 'Con bolsa' : 'Sin bolsa')

export function reporteAtrInventario(vista, tallas, apartados, filtros) {
  const apartadoDe = (f) => suma(tallas, (t) => apartados[`${f.producto.id}|${t}`])
  return crearReporte('ATR: inventario', [{
    titulo: 'Inventario ATR',
    columnas: ['Producto', 'Color', 'Bolsa', ...tallas, 'Total', 'Apartado por facturar'],
    filas: vista.map((f) => [f.producto.nombre, f.producto.color, bolsa(f.producto.con_bolsa), ...tallas.map((t) => f.porTalla[t] || 0), f.total, apartadoDe(f)]),
  }], { filtros })
}

export function reporteAtrOcs(ocs, { estado, aviso, faltan, filtros }) {
  return crearReporte('ATR: órdenes de compra', [
    {
      titulo: 'Órdenes de compra',
      columnas: ['OC', 'Planta / notas', 'Estado', 'Fecha OC', 'Entrega', 'Pedido', 'Surtido', 'Por facturar', 'Aviso'],
      filas: ocs.map((o) => [
        String(o.numero_oc), o.notas || '', estado(o.estado), fechaCelda(o.fecha_oc), fechaCelda(o.fecha_entrega),
        numeroCelda(o.pedido), numeroCelda(o.surtido), numeroCelda(o.apartado), aviso(o),
      ]),
    },
    ...(faltan.length ? [{
      titulo: 'Lo que falta',
      columnas: ['Producto', 'Talla', 'Piden', 'Hay', 'Falta'],
      filas: faltan.map((x) => [x.producto, x.talla, x.pendiente, x.existencia, x.falta]),
    }] : []),
  ], { filtros })
}

export function reporteAtrPorFacturar(surtidos) {
  return crearReporte('ATR: por facturar', [{
    titulo: 'Por facturar',
    columnas: ['OC', 'Planta / notas', 'Surtió', 'Fecha', 'Producto', 'Talla', 'Cantidad', 'Nota'],
    filas: surtidos.flatMap((s) => s.lineas.map((l) => [
      String(s.numero_oc), s.notas_oc || '', s.usuario || '', fechaCelda(s.fecha), l.producto, l.talla, numeroCelda(l.cantidad), s.nota || '',
    ])),
  }], { kpis: [{ etiqueta: 'Surtidos por facturar', valor: surtidos.length }, { etiqueta: 'Piezas apartadas', valor: suma(surtidos, (s) => s.piezas) }] })
}

export function reporteAtrPorSubir(porSubir, recientes) {
  return crearReporte('ATR: por subir a bodega', [
    {
      titulo: 'Por subir',
      columnas: ['Orden', 'Piezas', 'Cantidad tomada de', 'Terminada', 'Entrega', 'Prendas fuera del catálogo'],
      filas: porSubir.map(({ fila, sinSurtido, pedidas }) => [
        fila.order_number, sinSurtido ? pedidas : numeroCelda(fila.piezas), sinSurtido ? 'Lo pedido (sin surtido capturado)' : 'Lo surtido',
        fechaCelda(fila.terminado_en), fechaCelda(fila.requested_delivery_date), numeroCelda(fila.prendas_sin_ligar),
      ]),
    },
    {
      titulo: 'Subidas en 15 días',
      columnas: ['Orden', 'Fecha', 'Hora', 'Quién', 'Piezas', 'Notas'],
      filas: recientes.map((r) => [r.order_number, fechaCelda(r.subido_en), horaTexto(r.subido_en), r.usuario_nombre || '', numeroCelda(r.piezas), r.notas || '']),
    },
  ])
}

export function reporteAtrMicrosip(filas, sinLigar, filtros) {
  return crearReporte('ATR: revisión Microsip', [
    {
      titulo: 'Microsip contra la página',
      columnas: ['Producto', 'Talla', 'Microsip', 'Página', 'Diferencia'],
      filas: filas.map((f) => [f.producto.nombre, f.talla, f.microsip, f.pagina, f.diferencia]),
    },
    ...(sinLigar.length ? [{ titulo: 'Sin ligar', columnas: ['Artículo de Microsip', 'Cantidad'], filas: sinLigar.map((a) => [a.texto, numeroCelda(a.cantidad)]) }] : []),
  ], { filtros })
}

// --- Listas de órdenes ---

export function reporteOrdenesPasadas(ordenes, { tipo, filtros }) {
  return crearReporte('Órdenes pasadas', [{
    titulo: 'Órdenes pasadas',
    columnas: ['Folio', 'Folios anteriores', 'Cliente', 'Equipo', 'Tipo', 'Creada', 'Entrega', 'Piezas', 'Prendas'],
    filas: ordenes.map((o) => [
      o.order_number, (o.folios_externos || []).join(', '), o.client_name, o.equipo || '', tipo(o.order_type_key),
      fechaCelda(o.created_at), fechaCelda(o.requested_delivery_date), piezasDeOrden(o), textoPrendas(o),
    ]),
  }], { filtros })
}

export function reporteControlRapido(ordenes, estado, filtros = []) {
  return crearReporte('Control rápido de órdenes', [{
    titulo: 'Órdenes',
    columnas: ['Folio', 'Cliente', 'Estado'],
    filas: ordenes.map((o) => [o.order_number, o.client_name, estado(o)]),
  }], { filtros })
}

// --- Pedidos ---

export function reportePedidosColegio(colegios, pedidosDe, filtros = []) {
  const pesos = (v) => Math.round(v * 100) / 100
  const filas = colegios.flatMap((c) => pedidosDe(c.id).map((p) => {
    const abonos = pesos(suma(p.colegio_pedido_abonos || [], (a) => a.monto))
    return { colegio: c.nombre, p, abonos, anticipo: Number(p.anticipo_monto || 0), saldo: calcSaldo(p, p.colegio_pedido_abonos) }
  }))
  return crearReporte('Pedidos Colegio', [
    {
      titulo: 'Por colegio',
      columnas: ['Colegio', 'Pedidos', 'Subtotal ($)', 'Anticipos ($)', 'Abonos ($)', 'Saldo ($)'],
      filas: filas.length === 0 ? [] : colegios.map((c) => {
        const f = filas.filter((x) => x.p.colegio_id === c.id)
        return [c.nombre, f.length, ...[(x) => x.p.subtotal, (x) => x.anticipo, (x) => x.abonos, (x) => x.saldo].map((g) => pesos(suma(f, g)))]
      }),
    },
    {
      titulo: 'Pedidos',
      columnas: ['Colegio', 'Folio', 'Cliente', 'Referencia', 'Fecha', 'Subtotal ($)', 'Anticipo ($)', 'Abonos ($)', 'Saldo ($)'],
      filas: filas.map(({ colegio, p, abonos, anticipo, saldo }) => [
        colegio, p.folio, p.cliente_nombre, p.cliente_referencia || '', fechaCelda(p.fecha_pedido), numeroCelda(p.subtotal), anticipo, abonos, saldo,
      ]),
    },
  ], { filtros })
}

export function reportePedidos(pedidos, filtros) {
  return crearReporte('Pedidos', [{
    titulo: 'Pedidos',
    columnas: ['Folio', 'Cliente', 'Mostrador', 'Órdenes', 'Fecha', 'Total ($)', 'Saldo ($)'],
    // Los de mostrador no llevan cobro: en pantalla tampoco muestran total ni saldo.
    filas: pedidos.map((p) => [
      p.folio, p.cliente, p.es_mostrador ? 'Sí' : '', numeroCelda(p.ordenes), fechaCelda(p.created_at),
      p.es_mostrador ? null : numeroCelda(p.total), p.es_mostrador ? null : numeroCelda(p.saldo),
    ]),
  }], { filtros })
}

export function reportePedidosProveedor(pedidos, estado, filtros = []) {
  return crearReporte('Pedidos a Proveedor', [{
    titulo: 'Pedidos a Proveedor',
    columnas: ['Proveedor', 'Estado', 'Pidió', 'Fecha del pedido', 'Recibido'],
    filas: pedidos.map((p) => [p.proveedor, estado(p.estado), p.pedido_por, fechaCelda(p.fecha_pedido), fechaCelda(p.fecha_recepcion)]),
  }], { filtros })
}

// --- Revisión semanal de producción ---

// registros: [{ operadora, filas }] de las operadoras que se ven, o [] (semana importada).
export function reporteRevision(filas, registros, { filtros, kpis, base, mejora, comparado }) {
  return crearReporte('Revisión de producción', [
    {
      titulo: 'Operadoras',
      columnas: ['Lugar', 'Núm.', 'Operadora', 'Valor generado ($)', 'Base ($)', 'Mejora', 'Comparado', 'Bono meta ($)', 'Bono lugar ($)', 'Bono mejora ($)', 'Total ($)'],
      filas: filas.map((f) => [
        f.lugar, f.numero_operadora, f.nombre, numeroCelda(f.valor_generado), base(f), mejora(f), comparado(f),
        numeroCelda(f.bono_meta), numeroCelda(f.bono_lugar), numeroCelda(f.bono_mejora), numeroCelda(f.total_premio),
      ]),
    },
    ...(registros.length ? [{
      titulo: 'Detalle por operadora',
      columnas: ['Operadora', 'Fecha', 'Folio', 'Prenda', 'Parte', 'Operación', 'Piezas', 'Valor ($)'],
      filas: registros.flatMap(({ operadora, filas: rs }) => rs.map((r) => [
        operadora, fechaCelda(r.fecha), r.folio_operacion, r.prod_operaciones?.prenda, r.prod_operaciones?.parte, r.prod_operaciones?.operacion,
        numeroCelda(r.piezas), numeroCelda(r.valor),
      ])),
    }] : []),
  ], { filtros, kpis })
}

// --- Consumos, CRM, cotizaciones web y tareas ---

export function reporteConsumos(items) {
  return crearReporte('Consumos por prenda', [{
    titulo: 'Consumos por prenda',
    columnas: ['Prenda', 'Tallas', 'Consumo', 'Unidad'],
    filas: items.map((i) => [i.prenda, (i.tallas || []).join(', ') || 'Promedio general', numeroCelda(i.consumo), i.unidad]),
  }])
}

export function reportePrecisionConsumos(items) {
  return crearReporte('Precisión de consumos', [{
    titulo: 'Precisión de consumos',
    columnas: ['Prenda', 'Renglones comparados', 'Diferencia promedio (%)', 'Revisar'],
    filas: items.map((i) => [i.prenda, numeroCelda(i.renglones_comparados), Math.round(Number(i.diferencia_pct_promedio) * 10) / 10, i.alerta ? 'Sí' : '']),
  }])
}

export function reporteProspectos(filas, { estatus, responsable, seguimiento, filtros }) {
  return crearReporte('CRM: prospectos', [{
    titulo: 'Prospectos',
    columnas: ['Empresa', 'Ubicación', 'Contacto principal', 'Puesto', 'Estatus', 'Próximo seguimiento', 'Nota de seguimiento', 'Responsable'],
    filas: filas.map(({ e, principal, proximo }) => [
      e.nombre, e.ubicacion || '', principal?.nombre || '', principal?.puesto || '', estatus(e.estatus),
      fechaCelda(proximo?.fecha), seguimiento(e, proximo), responsable(e.responsable_id),
    ]),
  }], { filtros })
}

export function reporteCotizacionesWeb(filas, { estado, filtros }) {
  return crearReporte('Cotizaciones web', [{
    titulo: 'Cotizaciones web',
    columnas: ['Fecha', 'Nombre', 'Teléfono', 'Correo', 'Empresa', 'Productos', 'Estado'],
    filas: filas.map((f) => [fechaCelda(f.created_at), f.nombre, f.telefono || '', f.correo || '', f.empresa || '', (f.productos || []).join(', '), estado(f.estado)]),
  }], { filtros })
}

export function reporteTareasPorPersona(filas) {
  return crearReporte('Tareas por persona', [{
    titulo: 'Tareas por persona',
    columnas: ['Persona', 'Hechas', 'Pendientes', 'Vencidas'],
    filas: filas.map((r) => [r.persona.nombre || 'Sin nombre', r.hechas, r.pendientes, r.vencidas]),
  }])
}
