import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideBusquedaOrden } from '../utils/ordenesBusqueda'
import { useMemo, useState } from 'react'
import { useOrders } from '../hooks/useOrders'
import { useOrderTypes } from '../hooks/useOrderTypes'
import MonthCalendar from '../components/calendar/MonthCalendar'
import { Loading, ErrorState } from '../components/common/States'
import { isActiveStatus } from '../utils/status'
import AyudaModulo from '../components/common/AyudaModulo'

export default function CalendarPage() {
  const { orders, loading, error, refresh } = useOrders()
  const { typesByKey } = useOrderTypes()
  const [showCompleted, setShowCompleted] = useState(false)

  const visibleOrders = useMemo(
    () => (showCompleted ? orders : orders.filter((o) => isActiveStatus(o.status))),
    [orders, showCompleted]
  )

  const filtros = useFiltrosUrl(['q', 'tipo'])
  const { q, tipo } = filtros.valores
  const mostrar = useMemo(() => (tipo ? (o) => o.order_type_key === tipo : null), [tipo])
  const delTipo = useMemo(() => (mostrar ? visibleOrders.filter(mostrar) : visibleOrders), [visibleOrders, mostrar])
  // Con búsqueda cuenta las que coinciden; las demás siguen ahí, atenuadas.
  const coinciden = useMemo(() => delTipo.filter((o) => coincideBusquedaOrden(o, q)), [delTipo, q])
  const tipos = useMemo(
    () => [...new Set(visibleOrders.map((o) => o.order_type_key).filter(Boolean))]
      .map((k) => ({ valor: k, texto: typesByKey[k]?.label || k }))
      .sort((a, b) => a.texto.localeCompare(b.texto, 'es')),
    [visibleOrders, typesByKey]
  )

  if (loading) return <Loading label="Cargando calendario…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Calendario de producción <AyudaModulo id="calendario" /></h2>
        <label className="checkbox-label">
          <input type="checkbox" checked={showCompleted} onChange={(e) => setShowCompleted(e.target.checked)} />
          Incluir completadas
        </label>
      </div>
      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar folio o cliente (se resalta)…"
        selects={[{ nombre: 'tipo', etiqueta: 'Tipo', opciones: tipos }]}
        mostrando={coinciden.length}
        total={visibleOrders.length}
      />
      <MonthCalendar
        orders={visibleOrders}
        typesByKey={typesByKey}
        mostrar={mostrar}
        resalta={q.trim() ? (o) => coincideBusquedaOrden(o, q) : null}
      />
    </div>
  )
}
