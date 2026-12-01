import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideNombre } from '../utils/buscarPorNombre'
import ExportarBoton from '../components/common/ExportarBoton'
import { reportePedidosProveedor } from '../utils/reportesPantallas'
import { Link } from 'react-router-dom'
import { usePedidosTienda } from '../hooks/usePedidosTienda'
import PedidoTiendaCard from '../components/pedidos/PedidoTiendaCard'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import RequireRole from '../components/common/RequireRole'
import { canManagePedidosTienda, canViewPedidosTienda } from '../utils/permissions'
import { PEDIDO_TIENDA_ESTADOS } from '../lib/constants'
import { useAuth } from '../contexts/AuthContext'

// A diferencia del resto de la app, este módulo NO tiene modo invitado —
// trae costos reales de proveedor (ver canViewPedidosTienda).
export default function PedidosTiendaPage() {
  return (
    <RequireRole allow={canViewPedidosTienda}>
      <PedidosTiendaList />
    </RequireRole>
  )
}

function PedidosTiendaList() {
  const { role } = useAuth()
  const { pedidos, loading, error, refresh } = usePedidosTienda()

  const filtros = useFiltrosUrl(['q', 'estado'])
  const { q, estado } = filtros.valores
  const etiquetaEstado = (k) => PEDIDO_TIENDA_ESTADOS.find((e) => e.key === k)?.label || k
  const visibles = pedidos.filter((p) => (!estado || p.estado === estado)
    && coincideNombre(q, p.proveedor, p.pedido_por, ...(p.pedidos_tienda_articulos || []).map((a) => a.nombre_articulo)))

  if (loading) return <Loading label="Cargando pedidos…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Pedidos a Proveedor</h2>
        <div className="acciones-titulo">
          <ExportarBoton
            compacto
            nombreArchivo="Pedidos a Proveedor"
            vacio={visibles.length === 0}
            obtenerReporte={() => reportePedidosProveedor(visibles, etiquetaEstado, [['Búsqueda', q.trim()], ['Estado', estado && etiquetaEstado(estado)]])}
          />
        </div>
      </div>
      <p className="page-subtitle">
        Registro centralizado de qué se pidió, a quién, y qué llegó realmente al verificarlo.
      </p>

      {canManagePedidosTienda(role) && (
        <Link to="/pedidos-proveedor/nuevo" className="btn btn--primary">
          + Nuevo pedido
        </Link>
      )}

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar proveedor o artículo…"
        selects={[{ nombre: 'estado', etiqueta: 'Estado', opciones: PEDIDO_TIENDA_ESTADOS.map((e) => ({ valor: e.key, texto: e.label })) }]}
        mostrando={visibles.length}
        total={pedidos.length}
      />
      {pedidos.length > 0 && visibles.length === 0 && <EmptyState>Ningún pedido coincide con estos filtros.</EmptyState>}

      {pedidos.length === 0 ? (
        <EmptyState>Todavía no hay pedidos a proveedor registrados.</EmptyState>
      ) : (
        <div className="order-grid" style={{ marginTop: 16 }}>
          {visibles.map((pedido) => (
            <PedidoTiendaCard key={pedido.id} pedido={pedido} />
          ))}
        </div>
      )}
    </div>
  )
}
