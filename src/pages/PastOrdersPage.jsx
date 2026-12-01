import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { enRango, textoRango } from '../utils/filtrosUrl'
import ExportarBoton from '../components/common/ExportarBoton'
import { reporteOrdenesPasadas } from '../utils/reportesPantallas'
import { coincideBusquedaOrden } from '../utils/ordenesBusqueda'
import { useMemo } from 'react'
import { useOrders } from '../hooks/useOrders'
import { useOrderTypes } from '../hooks/useOrderTypes'
import OrderCard from '../components/orders/OrderCard'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import AyudaModulo from '../components/common/AyudaModulo'

// Órdenes ya entregadas — nunca se borran, solo se sacan de "Todas las
// órdenes" del Dashboard (ver DashboardPage.jsx) para que no se mezclen
// con lo que sigue en proceso. Aquí sigue estando toda la información:
// prendas, fotos, documentos, historial, PDF — nada cambia salvo dónde se
// ven.
export default function PastOrdersPage() {
  const { orders, loading, error, refresh } = useOrders()
  const { typesByKey } = useOrderTypes()
  const filtros = useFiltrosUrl(['q', 'tipo', 'cliente', 'desde', 'hasta'])
  const { q, tipo, cliente, desde, hasta } = filtros.valores

  const pastOrders = useMemo(() => orders.filter((o) => o.status === 'completado'), [orders])

  const filteredOrders = useMemo(
    () => pastOrders
      .filter((o) => (!tipo || o.order_type_key === tipo)
        && (!cliente || (o.client_name || '').trim() === cliente)
        && enRango(o.requested_delivery_date, desde, hasta)
        && coincideBusquedaOrden(o, q, (o.items || []).map((i) => i.garment)))
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)),
    [pastOrders, q, tipo, cliente, desde, hasta]
  )
  // Las opciones salen de las órdenes que hay, no del catálogo: un tipo ya
  // desactivado también tiene órdenes pasadas.
  const opciones = useMemo(() => {
    const unicos = (f) => [...new Set(pastOrders.map(f).filter(Boolean))]
    const porTexto = (a, b) => a.texto.localeCompare(b.texto, 'es')
    return {
      tipos: unicos((o) => o.order_type_key).map((k) => ({ valor: k, texto: typesByKey[k]?.label || k })).sort(porTexto),
      clientes: unicos((o) => (o.client_name || '').trim()).map((n) => ({ valor: n, texto: n })).sort(porTexto),
    }
  }, [pastOrders, typesByKey])

  if (loading) return <Loading label="Cargando órdenes pasadas…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Órdenes pasadas <AyudaModulo id="ordenes-pasadas" /></h2>
        <div className="acciones-titulo">
          <ExportarBoton
            compacto
            nombreArchivo="Órdenes pasadas"
            vacio={filteredOrders.length === 0}
            obtenerReporte={() => reporteOrdenesPasadas(filteredOrders, {
              tipo: (k) => typesByKey[k]?.label || k,
              filtros: [
                ['Búsqueda', q.trim()],
                ['Tipo', tipo && (typesByKey[tipo]?.label || tipo)],
                ['Cliente', cliente],
                ['Entrega', textoRango(desde, hasta)],
              ],
            })}
          />
        </div>
      </div>
      <p className="page-subtitle">Órdenes ya entregadas — se archivan aquí, nunca se borran.</p>

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar folio, cliente o prenda…"
        selects={[
          { nombre: 'tipo', etiqueta: 'Tipo', opciones: opciones.tipos },
          { nombre: 'cliente', etiqueta: 'Cliente', opciones: opciones.clientes },
        ]}
        fechas={{ desde: 'desde', hasta: 'hasta', etiqueta: 'Entrega' }}
        mostrando={filteredOrders.length}
        total={pastOrders.length}
      />

      {filteredOrders.length === 0 ? (
        <EmptyState>
          {pastOrders.length === 0 ? 'Todavía no hay órdenes entregadas.' : 'No hay órdenes que coincidan con estos filtros.'}
        </EmptyState>
      ) : (
        <div className="order-grid">
          {filteredOrders.map((order) => (
            <OrderCard key={order.id} order={order} orderType={typesByKey[order.order_type_key]} />
          ))}
        </div>
      )}
    </div>
  )
}
