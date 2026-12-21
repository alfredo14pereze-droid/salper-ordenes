import { supabase } from '../lib/supabaseClient'

// V209/V210 — Inventario de batas de ATR. Lectura directa (RLS: atr.ver);
// escritura solo por RPC atr_* — ver supabase/schema_v210_atr_movimientos_rpc.sql.
// Existencia = suma de movimientos (vista atr_existencias).

function sinCliente() {
  return supabase ? null : new Error('Supabase no está configurado (revisa tu archivo .env).')
}

async function todas(armar) {
  const out = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await armar().range(desde, desde + 999)
    if (error) return { data: null, error }
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return { data: out, error: null }
}

// Batas del catálogo de ATR (cliente con nombre "ATR").
export async function fetchAtrProductos() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const { data: cli, error } = await supabase.from('clientes').select('id').ilike('nombre', 'atr').maybeSingle()
  if (error) return { data: null, error }
  if (!cli) return { data: null, error: new Error('No existe el cliente ATR.') }
  const r = await supabase
    .from('productos')
    // `bordados`: el logo de ATR (pecho izquierdo) se copia a la orden de taller, como en Nueva orden.
    .select('id, nombre, garment, color, pantone, tela_id, foto_url, tallas, especificaciones, bordados')
    .eq('cliente_id', cli.id)
    .order('nombre')
  if (r.error) return r
  // Nombre de la tela (tafetán): la orden de taller guarda tela_id Y tela_nombre.
  const telaIds = [...new Set(r.data.map((p) => p.tela_id).filter(Boolean))]
  const t = telaIds.length ? await supabase.from('telas').select('id, nombre').in('id', telaIds) : { data: [] }
  if (t.error) return { data: null, error: t.error }
  const telaPorId = Object.fromEntries((t.data || []).map((x) => [x.id, x]))
  return {
    data: r.data.map((p) => ({ ...p, con_bolsa: p.especificaciones?.bolsa ?? null, tela: telaPorId[p.tela_id] || null })),
    error: null,
  }
}

export async function fetchAtrExistencias() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return todas(() => supabase.from('atr_existencias').select('*').order('producto').order('talla'))
}

export async function fetchAtrHayCargaInicial() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const { data, error } = await supabase
    .from('atr_movimientos')
    .select('id, fecha_corte, creado_en, usuario_nombre')
    .eq('tipo', 'carga_inicial')
    .order('creado_en', { ascending: false })
    .limit(1)
  if (error) return { data: null, error }
  return { data: data[0] || null, error: null }
}

// Historial de una línea (producto + talla), con el folio de la orden si aplica.
export async function fetchAtrHistorial(productoId, talla) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const r = await todas(() =>
    supabase
      .from('atr_movimientos')
      .select('*')
      .eq('producto_id', productoId)
      .eq('talla', talla)
      .order('creado_en', { ascending: false })
      .order('id', { ascending: false }),
  )
  if (r.error) return r
  const ids = [...new Set(r.data.map((m) => m.order_id).filter(Boolean))]
  let folios = {}
  if (ids.length) {
    const o = await supabase.from('orders').select('id, order_number').in('id', ids)
    if (!o.error) folios = Object.fromEntries(o.data.map((x) => [x.id, x.order_number]))
  }
  // V215 — surtidos: folio de la OC
  const lineaIds = [...new Set(r.data.map((m) => m.oc_linea_id).filter(Boolean))]
  let ocDeLinea = {}
  if (lineaIds.length) {
    const ls = await supabase.from('atr_oc_lineas').select('id, oc_id').in('id', lineaIds)
    if (!ls.error && ls.data.length) {
      const ocIds = [...new Set(ls.data.map((x) => x.oc_id))]
      const os = await supabase.from('atr_ordenes_compra').select('id, numero_oc').in('id', ocIds)
      const num = os.error ? {} : Object.fromEntries(os.data.map((x) => [x.id, x.numero_oc]))
      ocDeLinea = Object.fromEntries(ls.data.map((x) => [x.id, { oc_id: x.oc_id, numero_oc: num[x.oc_id] || null }]))
    }
  }
  return {
    data: r.data.map((m) => ({
      ...m,
      folio: m.order_id ? folios[m.order_id] || null : null,
      oc: m.oc_linea_id ? ocDeLinea[m.oc_linea_id] || null : null,
    })),
    error: null,
  }
}

// lineas: [{ producto_id, talla, cantidad }]
export async function cargarInicialAtr(fechaCorte, lineas, otraCarga = false) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_cargar_inicial', { p_fecha_corte: fechaCorte, p_lineas: lineas, p_otra_carga: otraCarga })
}

export async function registrarEntregaAtr(lineas, nota, permitirNegativo = false) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_registrar_entrega', { p_lineas: lineas, p_nota: nota || null, p_permitir_negativo: permitirNegativo })
}

export async function registrarAjusteAtr(productoId, talla, cantidad, nota) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_registrar_ajuste', { p_producto_id: productoId, p_talla: talla, p_cantidad: cantidad, p_nota: nota })
}

export async function crearProductoAtr(conBolsa, color) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_crear_producto', { p_con_bolsa: conBolsa, p_color: color })
}

// V211 — ¿la orden es de ATR y ya se sumó al inventario? (cualquier sesión)
export async function fetchAtrEstadoOrden(orderId) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const { data, error } = await supabase.rpc('atr_estado_orden', { p_order_id: orderId })
  if (error) return { data: null, error }
  return { data: Array.isArray(data) ? data[0] || null : data, error: null }
}

// ---------------------------------------------------------------------
// V215 — Órdenes de compra de ATR (schema_v215_atr_ordenes_compra.sql).
// Lectura por RPC (atr.ver); escritura: atr_oc_guardar / atr_oc_cancelar
// (atr.oc). El PDF va al bucket privado orden-documentos, carpeta atr-oc/.
// ---------------------------------------------------------------------
const BUCKET_DOCS = 'orden-documentos'

export async function fetchAtrOcLista() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_oc_lista')
}

export async function fetchAtrOcDetalle(ocId) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_oc_detalle', { p_oc_id: ocId })
}

// Lo aprendido en OCs anteriores → { [texto]: producto_id }
export async function fetchAtrOcAlias(textos) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const lista = [...new Set((textos || []).filter(Boolean))]
  if (!lista.length) return { data: {}, error: null }
  const { data, error } = await supabase.rpc('atr_oc_alias_buscar', { p_textos: lista })
  if (error) return { data: null, error }
  return { data: Object.fromEntries((data || []).map((x) => [String(x.texto).toLowerCase().replace(/\s+/g, ' ').trim(), x.producto_id])), error: null }
}

// oc: { numero_oc, fecha_oc, fecha_entrega, pdf_url, leido_pdf, notas, lineas: [{producto_id, talla, cantidad, texto_pdf}] }
export async function guardarAtrOc(oc) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_oc_guardar', {
    p_numero_oc: oc.numero_oc,
    p_fecha_oc: oc.fecha_oc || null,
    p_fecha_entrega: oc.fecha_entrega || null,
    p_pdf_url: oc.pdf_url || null,
    p_leido_pdf: oc.leido_pdf || null,
    p_notas: oc.notas || null,
    p_lineas: oc.lineas,
  })
}

// Regresa cuántas piezas tenía surtidas (no se revierten).
export async function cancelarAtrOc(ocId, motivo) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_oc_cancelar', { p_oc_id: ocId, p_motivo: motivo })
}

export async function subirPdfOcAtr(file) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const limpio = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80)
  const path = `atr-oc/${Date.now()}-${limpio}`
  const { error } = await supabase.storage.from(BUCKET_DOCS).upload(path, file, { contentType: file.type || 'application/pdf', upsert: false })
  return error ? { data: null, error } : { data: path, error: null }
}

export async function urlPdfOcAtr(path) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const { data, error } = await supabase.storage.from(BUCKET_DOCS).createSignedUrl(path, 600)
  return error ? { data: null, error } : { data: data.signedUrl, error: null }
}

// V215 — Parte 4: "Qué nos falta", surtir y deshacer surtidos.
export async function fetchAtrFaltantes() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_faltantes')
}

// lineas: [{ oc_linea_id, cantidad }]. Si alguna talla quedaría en negativo
// la base responde "NEGATIVO: …" y no guarda (se vuelve a mandar con permitir).
// Regresa el surtido_id.
export async function surtirAtrOc(ocId, lineas, nota, permitirNegativo = false) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_surtir_oc', { p_oc_id: ocId, p_lineas: lineas, p_nota: nota || null, p_permitir_negativo: permitirNegativo })
}

export async function deshacerSurtidoAtr(surtidoId, motivo) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_deshacer_surtido', { p_surtido_id: surtidoId, p_motivo: motivo })
}

// V221 — Surtidos de una OC (apartados, entregados con factura y cancelados) con sus líneas.
export async function fetchAtrSurtidosOc(ocId) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_surtidos_oc', { p_oc_id: ocId })
}

// V221 — Contabilidad: surtidos apartados que faltan de confirmar con factura.
export async function fetchAtrPorFacturar() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_por_facturar')
}

// V221 — Confirma la entrega (factura): ahí se descuenta del inventario.
export async function confirmarEntregaAtr(surtidoId, factura) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_confirmar_entrega', { p_surtido_id: surtidoId, p_factura: factura })
}

// V221 — Apartado (surtido sin facturar) por bata y talla, para el inventario.
export async function fetchAtrApartadosBt() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_apartados_bt')
}

export async function fetchAtrClienteId() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_cliente_id')
}

// V216 — orden de taller para inventario ATR (sin precio). La pueden crear
// quienes tienen atr.taller aunque su rol no cree órdenes normales.
export async function crearOrdenTallerAtr({ description, requestedDeliveryDate, items, foliosExternos, createdAt }) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_crear_orden_taller', {
    p_description: description || null,
    p_requested_delivery_date: requestedDeliveryDate,
    p_items: items,
    p_folios_externos: foliosExternos || [],
    p_created_at: createdAt || null,
  })
}

// V222 — Surtir como Frisa: apartar renglón por renglón (se guarda al
// momento) y luego "Surtir lo apartado" eligiendo quién surtió.
export async function apartarRenglonAtr(ocLineaId, cantidad) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_apartar_renglon', { p_oc_linea_id: ocLineaId, p_cantidad: cantidad })
}

export async function terminarSurtidoAtr(ocId, { personaId, personaNombre, nota }) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_surtido_terminar', { p_oc_id: ocId, p_persona_id: personaId || null, p_persona_nombre: personaNombre || null, p_nota: nota || null })
}

export async function fetchAtrSurtidoPersonas() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_surtido_personas')
}

// V224 — "Subir a bodega" como en Frisa: la orden terminada queda por subir.
export async function fetchAtrPorSubir() {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_por_subir')
}

export async function fetchAtrSubidasRecientes(dias = 15) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_subidas_recientes', { p_dias: dias })
}

export async function fetchAtrSubidaOrden(orderId) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  const { data, error } = await supabase.rpc('atr_subida_orden', { p_order_id: orderId })
  if (error) return { data: null, error }
  return { data: Array.isArray(data) ? data[0] || null : data, error: null }
}

// lineas: [{ item_index, size_index, cantidad }]
export async function subirAtrOrden(orderId, lineas, notas) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_subir_orden', { p_order_id: orderId, p_lineas: lineas, p_notas: notas || null })
}

// V233 — Recepción parcial: órdenes de ATR en el taller con lo que falta por renglón.
// Con orderId, solo esa orden (esté o no terminada).
export async function fetchAtrEnTaller(orderId = null) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_en_taller', { p_order_id: orderId })
}

export async function recibirAtrParcial(orderId, lineas, notas) {
  const e = sinCliente()
  if (e) return { data: null, error: e }
  return supabase.rpc('atr_recibir_parcial', { p_order_id: orderId, p_lineas: lineas, p_notas: notas || null })
}
