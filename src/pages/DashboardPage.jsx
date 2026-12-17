import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { coincideBusquedaOrden } from '../utils/ordenesBusqueda'
import { useOrders } from '../hooks/useOrders'
import { useOrderTypes } from '../hooks/useOrderTypes'
import { isActiveStatus, matchesStatusGroups } from '../utils/status'
import { STATUS_GROUPS } from '../lib/constants'
import OrderCard from '../components/orders/OrderCard'
import OrderFilters from '../components/orders/OrderFilters'
import UpcomingOrders from '../components/orders/UpcomingOrders'
import PorConfirmarOrders from '../components/orders/PorConfirmarOrders'
import AnnouncementBanner from '../components/announcements/AnnouncementBanner'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import { useAuth } from '../contexts/AuthContext'
import { esChofer, hasRestrictedNav, isTiendaBasica } from '../utils/permissions'
import { esRolDeEstacion } from '../config/vistasPorRol'
import EstacionHomePage from './EstacionHomePage'
import ChoferHomePage from './ChoferHomePage'
import MisKpis from '../components/kpis/MisKpis'
import AyudaModulo from '../components/common/AyudaModulo'

const emptyFilters = { types: [], statuses: [], search: '' }

// V231 — los filtros sobreviven a abrir una orden y regresar (antes el
// Dashboard se desmontaba y volvían a cero). Se guardan en sessionStorage:
// duran lo que dure la pestaña, no se quedan pegados para siempre.
const FILTROS_KEY = 'salper.dashboard.filtros'
function leerFiltrosGuardados() {
  try {
    const f = JSON.parse(sessionStorage.getItem(FILTROS_KEY) || 'null')
    if (!f || typeof f !== 'object') return emptyFilters
    return {
      types: Array.isArray(f.types) ? f.types.filter((v) => typeof v === 'string') : [],
      statuses: Array.isArray(f.statuses) ? f.statuses.filter((v) => typeof v === 'string') : [],
      search: typeof f.search === 'string' ? f.search : '',
    }
  } catch {
    return emptyFilters
  }
}

// Grupos de filtro para el Dashboard: sin "Completado" — esas órdenes ya
// no viven aquí, viven en /pasadas (ver PastOrdersPage.jsx). Filtrar por
// "Completado" en este tablero siempre daría cero resultados, así que ni
// se ofrece como chip.
const DASHBOARD_STATUS_GROUPS = STATUS_GROUPS.filter((g) => g.key !== 'completado')

// V96 — los 5 roles de etapa de fábrica aterrizan en su propia vista de
// estación ("Siguientes órdenes"), no en este Dashboard completo. Mismo
// criterio que ya usaban hasRestrictedNav/isTiendaBasica para recortar el
// nav, pero esta vez cambia también el CONTENIDO de la ruta "/" — sin ruta
// nueva, para que cualquier link/QR que apunte aquí siga funcionando igual
// para todos los roles. El branch vive en este wrapper (no dentro de
// DashboardContent) para no romper las reglas de hooks: cada rama monta un
// componente distinto con su propio set de hooks, en vez de un `return`
// temprano entre llamadas a hooks del mismo componente.
// KPIs (Fase 1) — "Mis KPIs" va arriba del inicio de CUALQUIER rol que tenga
// asignaciones activas; sin asignaciones no pinta nada.
export default function DashboardPage() {
  const { role } = useAuth()
  let inicio
  if (esRolDeEstacion(role)) inicio = <EstacionHomePage />
  else if (esChofer(role)) inicio = <ChoferHomePage />
  else inicio = <DashboardContent />
  // Las vistas de estación y chofer son una columna angosta: Mis KPIs se alinea con ella.
  const angosto = esRolDeEstacion(role) || esChofer(role)
  return (
    <>
      <MisKpis angosto={angosto} />
      {inicio}
    </>
  )
}

function DashboardContent() {
  const { role } = useAuth()
  const { orders, loading, error, refresh } = useOrders()
  const { typesByKey, orderTypes } = useOrderTypes()
  const [filters, setFilters] = useState(leerFiltrosGuardados)
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTROS_KEY, JSON.stringify(filters))
    } catch {
      // sin sessionStorage (modo privado raro): solo no se recuerda.
    }
  }, [filters])
  // Mismo criterio de visibilidad que tenían estos 2 links cuando vivían
  // en el nav principal (ver AppLayout.jsx): fábrica no ve "Órdenes
  // pasadas", 'tienda' no ve ninguno de los dos.
  const restricted = hasRestrictedNav(role)
  const tiendaBasica = isTiendaBasica(role)

  const activeOrders = useMemo(
    () => orders.filter((o) => isActiveStatus(o.status) && !o.cancelled_at),
    [orders]
  )

  const upcoming = useMemo(
    () => [...activeOrders].sort((a, b) => new Date(a.requested_delivery_date) - new Date(b.requested_delivery_date)),
    [activeOrders]
  )

  // Las completadas se van a "Órdenes pasadas" (no se borran, solo dejan
  // de mezclarse aquí con lo que sigue en proceso).
  const currentOrders = useMemo(() => orders.filter((o) => o.status !== 'completado'), [orders])
  const completedCount = orders.length - currentOrders.length

  // Listas para entregar (estado 'terminado'): acceso directo arriba de la lista.
  const listasCount = useMemo(
    () => currentOrders.filter((o) => o.status === 'terminado' && !o.cancelled_at && !o.eliminada_en).length,
    [currentOrders]
  )
  const soloListas = filters.statuses.length === 1 && filters.statuses[0] === 'lista_entregar'
  function verListas() {
    setFilters((f) => ({ ...f, statuses: soloListas ? [] : ['lista_entregar'] }))
    document.querySelector('.dashboard-all-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const filteredOrders = useMemo(() => {
    return currentOrders.filter((order) => {
      if (filters.types.length > 0 && !filters.types.includes(order.order_type_key)) return false
      if (!matchesStatusGroups(order.status, filters.statuses)) return false
      if (filters.search.trim()) {
        // V37: también busca por folio externo (control anterior); V126: ver
        // utils/ordenesBusqueda.js (tolera espacios/guiones, "ORD 0007").
        if (!coincideBusquedaOrden(order, filters.search)) return false
      }
      return true
    })
  }, [currentOrders, filters])

  // V126 — las completadas no se mezclan aquí, pero si se busca algo y solo
  // existe en una completada (un folio viejo), antes se veía "no hay órdenes"
  // sin pista de dónde estaba: ahora se muestran aparte.
  const completedMatches = useMemo(() => {
    if (!filters.search.trim()) return []
    return orders.filter(
      (o) =>
        o.status === 'completado' &&
        (filters.types.length === 0 || filters.types.includes(o.order_type_key)) &&
        coincideBusquedaOrden(o, filters.search)
    )
  }, [orders, filters])

  if (loading) return <Loading label="Cargando órdenes…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Dashboard <AyudaModulo id="dashboard" /></h2>
        {/* V34: "Órdenes pasadas" y "Control rápido" dejaron de ser links
            del nav principal (se estaba amontonando arriba) — ahora viven
            aquí, como botones dentro del propio Dashboard. "Resumen" se
            sumó después con el mismo criterio. "Estadísticas" pasó por
            aquí en V35 pero V36 la subió a su propia pestaña del menú
            lateral (pedido del usuario) — ya no vive en este grupo. */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!tiendaBasica && (
            <Link to="/resumen" className="btn btn--ghost btn--small">
              Resumen
            </Link>
          )}
          {!restricted && !tiendaBasica && (
            <Link to="/pasadas" className="btn btn--ghost btn--small">
              Órdenes pasadas
            </Link>
          )}
          {!tiendaBasica && (
            <Link to="/control-rapido" className="btn btn--ghost btn--small">
              Control rápido
            </Link>
          )}
        </div>
      </div>

      <AnnouncementBanner />

      {/* admin_fabrica ve primero lo que falta confirmar. */}
      {role === 'admin_fabrica' && <PorConfirmarOrders orders={currentOrders} typesByKey={typesByKey} onUpdated={refresh} />}

      <UpcomingOrders orders={upcoming} typesByKey={typesByKey} onUpdated={refresh} />

      <section className="dashboard-all-orders">
        <div className="section-header">
          <h2 className="section-title">Todas las órdenes</h2>
          <span className="section-count">{filteredOrders.length} de {currentOrders.length}</span>
        </div>

        {listasCount > 0 && (
          <button type="button" className={`listas-entregar${soloListas ? ' listas-entregar--activo' : ''}`} onClick={verListas}>
            <span>
              ✓ <b>{listasCount}</b> {listasCount === 1 ? 'orden lista' : 'órdenes listas'} para entregar
            </span>
            <span className="listas-entregar__accion">{soloListas ? 'Ver todas' : 'Ver solo esas'}</span>
          </button>
        )}

        <OrderFilters orderTypes={orderTypes} filters={filters} onChange={setFilters} statuses={DASHBOARD_STATUS_GROUPS} />

        {completedCount > 0 && (
          <p className="page-subtitle" style={{ marginTop: -8 }}>
            {completedCount} orden{completedCount === 1 ? '' : 'es'} completada{completedCount === 1 ? '' : 's'} — están
            en <Link to="/pasadas">Órdenes pasadas</Link>.
          </p>
        )}

        {filteredOrders.length === 0 ? (
          <EmptyState>No hay órdenes que coincidan con estos filtros.</EmptyState>
        ) : (
          <div className="order-grid">
            {filteredOrders.map((order) => (
              <OrderCard key={order.id} order={order} orderType={typesByKey[order.order_type_key]} onUpdated={refresh} />
            ))}
          </div>
        )}

        {completedMatches.length > 0 && (
          <>
            <h3 className="section-title" style={{ marginTop: 24 }}>
              También en Órdenes pasadas ({completedMatches.length})
            </h3>
            <div className="order-grid">
              {completedMatches.map((order) => (
                <OrderCard key={order.id} order={order} orderType={typesByKey[order.order_type_key]} onUpdated={refresh} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
