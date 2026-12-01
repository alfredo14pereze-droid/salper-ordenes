// Parte pura del buscador global (components/layout/BuscadorGlobal.jsx).
import { coincideFolio } from './buscarPorNombre.js'
import { coincideBusquedaOrden } from './ordenesBusqueda.js'

export const MIN_LETRAS = 2
export const MAX_POR_GRUPO = 6

const plano = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const recientes = (campo) => (a, b) => String(b[campo] || '').localeCompare(String(a[campo] || ''))

// Primero el folio exacto, luego lo más reciente.
function ordenar(lista, texto, folio, campoFecha) {
  const q = plano(texto)
  const exacto = (x) => Number(plano(x[folio]) === q)
  return [...lista].sort((a, b) => exacto(b) - exacto(a) || recientes(campoFecha)(a, b))
}

// datos: { ordenes?, pendientes?, colegio? }. Un grupo que no viene (su rol no
// lo ve, o no cargó) no sale. Regresa [{ id, titulo, total, resultados: [{ clave, a, folio, cliente, detalle }] }].
export function buscarEnTodo(texto, datos, { estadoOrden = (k) => k, estadoPendiente = (k) => k } = {}) {
  if (plano(texto.normalize('NFD')).length < MIN_LETRAS) return []
  const grupos = [
    {
      id: 'ordenes',
      titulo: 'Órdenes',
      lista: ordenar((datos.ordenes || []).filter((o) => coincideBusquedaOrden(o, texto)), texto, 'order_number', 'created_at'),
      fila: (o) => ({ a: `/orden/${o.id}`, folio: o.order_number, cliente: o.client_name, detalle: o.cancelled_at ? 'Cancelada' : estadoOrden(o.status) }),
    },
    {
      id: 'colegio',
      titulo: 'Pedidos Colegio',
      lista: ordenar((datos.colegio || []).filter((p) => coincideFolio(texto, [p.folio], p.cliente_nombre, p.cliente_referencia)), texto, 'folio', 'fecha_pedido'),
      fila: (p) => ({ a: `/pedidos-colegio/${p.id}`, folio: p.folio, cliente: p.cliente_nombre, detalle: p.cliente_referencia || '' }),
    },
    {
      id: 'pendientes',
      titulo: 'Pendientes',
      lista: ordenar((datos.pendientes || []).filter((p) => coincideFolio(texto, [p.folio], p.cliente_nombre)), texto, 'folio', 'created_at'),
      fila: (p) => ({ a: `/pendientes/${p.id}`, folio: p.folio, cliente: p.cliente_nombre || 'Se queda en la tienda', detalle: estadoPendiente(p.estado) }),
    },
  ]
  return grupos.filter((g) => g.lista.length > 0).map(({ id, titulo, lista, fila }) => ({
    id,
    titulo,
    total: lista.length,
    resultados: lista.slice(0, MAX_POR_GRUPO).map((x) => ({ clave: `${id}-${x.id}`, ...fila(x) })),
  }))
}
