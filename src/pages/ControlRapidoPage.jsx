import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { useOrderTypes } from '../hooks/useOrderTypes'
import { coincideBusquedaOrden } from '../utils/ordenesBusqueda'
import ExportarBoton from '../components/common/ExportarBoton'
import { reporteControlRapido } from '../utils/reportesPantallas'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAllOrdersForControl, fetchAllOrdenEtapas, subscribeToOrderChanges } from '../services/ordersService'
import { getStatus } from '../utils/status'
import { ETAPA_LABELS } from '../lib/constants'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import AyudaModulo from '../components/common/AyudaModulo'

// "Control rápido de órdenes" (V24, tarea 9 de Roles y permisos): tabla de
// solo lectura — folio, cliente, estado — visible para TODOS los roles
// (y para invitados, mismo criterio de visibilidad total que el resto de
// la app). A diferencia del Dashboard, esta SÍ incluye las órdenes
// eliminadas (eliminada_en no nulo), mostrando "Eliminada" en vez de la
// etapa — es la única pantalla donde una orden eliminada sigue siendo
// visible.
function estadoParaOrden(order, etapasPorOrden) {
  if (order.eliminada_en) return { label: 'Eliminada', color: '#e5e1d8', textColor: '#16130f' }

  const etapas = etapasPorOrden[order.id] || []
  const activas = etapas.filter((e) => e.estado === 'en_proceso')
  if (activas.length > 0) {
    const label = activas.map((e) => ETAPA_LABELS[e.etapa] || e.etapa).join(' + ')
    return { label, color: '#fde6b8', textColor: '#16130f' }
  }
  const s = getStatus(order.status)
  return { label: s.label, color: s.color, textColor: s.textColor }
}

export default function ControlRapidoPage() {
  const [orders, setOrders] = useState([])
  const [etapasPorOrden, setEtapasPorOrden] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const { typesByKey } = useOrderTypes()
  const filtros = useFiltrosUrl(['q', 'estado', 'tipo', 'eliminada'])
  const { q, estado: fEstado, tipo, eliminada } = filtros.valores

  // El estado que se ve combina etapas activas y estado de la orden, así que
  // el filtro usa ese mismo texto.
  const conEstado = useMemo(() => orders.map((o) => ({ o, estado: estadoParaOrden(o, etapasPorOrden) })), [orders, etapasPorOrden])
  const visibles = useMemo(
    () => conEstado.filter(({ o, estado }) => (!fEstado || estado.label === fEstado)
      && (!tipo || o.order_type_key === tipo)
      && (!eliminada || (eliminada === 'si') === Boolean(o.eliminada_en))
      && coincideBusquedaOrden(o, q)),
    [conEstado, q, fEstado, tipo, eliminada]
  )
  const opciones = useMemo(() => {
    const unicos = (lista) => [...new Set(lista.filter(Boolean))]
    const porTexto = (a, b) => a.texto.localeCompare(b.texto, 'es')
    return {
      estados: unicos(conEstado.map((x) => x.estado.label)).map((e) => ({ valor: e, texto: e })).sort(porTexto),
      tipos: unicos(orders.map((o) => o.order_type_key)).map((k) => ({ valor: k, texto: typesByKey[k]?.label || k })).sort(porTexto),
    }
  }, [conEstado, orders, typesByKey])

  const load = useCallback(async () => {
    const [{ data: ordersData, error: ordersError }, { data: etapasData, error: etapasError }] = await Promise.all([
      fetchAllOrdersForControl(),
      fetchAllOrdenEtapas(),
    ])

    if (ordersError || etapasError) {
      setError(ordersError || etapasError)
      setLoading(false)
      return
    }

    const grouped = {}
    for (const et of etapasData || []) {
      if (!grouped[et.order_id]) grouped[et.order_id] = []
      grouped[et.order_id].push(et)
    }

    setOrders(ordersData || [])
    setEtapasPorOrden(grouped)
    setError(null)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const unsubscribe = subscribeToOrderChanges(() => load())
    return unsubscribe
  }, [load])

  if (loading) return <Loading label="Cargando…" />
  if (error) return <ErrorState error={error} onRetry={load} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Control rápido de órdenes <AyudaModulo id="control-rapido" /></h2>
        <ExportarBoton
          compacto
          nombreArchivo="Control rápido"
          vacio={visibles.length === 0}
          obtenerReporte={() => reporteControlRapido(visibles.map((x) => x.o), (o) => estadoParaOrden(o, etapasPorOrden).label, [
            ['Búsqueda', q.trim()],
            ['Estado', fEstado],
            ['Tipo', tipo && (typesByKey[tipo]?.label || tipo)],
            ['Eliminadas', eliminada && (eliminada === 'si' ? 'Solo eliminadas' : 'Sin eliminadas')],
          ])}
        />
      </div>
      <p className="page-subtitle">Folio, cliente y estado de todas las órdenes — incluidas las eliminadas.</p>

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar folio o cliente…"
        selects={[
          { nombre: 'estado', etiqueta: 'Estado', opciones: opciones.estados },
          { nombre: 'tipo', etiqueta: 'Tipo', opciones: opciones.tipos },
          { nombre: 'eliminada', etiqueta: 'Eliminadas', todos: 'Con eliminadas', opciones: [{ valor: 'no', texto: 'Sin eliminadas' }, { valor: 'si', texto: 'Solo eliminadas' }] },
        ]}
        mostrando={visibles.length}
        total={orders.length}
      />

      {visibles.length === 0 && <EmptyState>Ninguna orden coincide con estos filtros.</EmptyState>}
      <div style={{ overflowX: 'auto' }}>
        <table className="simple-table">
          <thead>
            <tr>
              <th>Folio</th>
              <th>Cliente</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map(({ o, estado }) => {
              return (
                <tr key={o.id}>
                  <td>
                    <Link to={`/orden/${o.id}`}>{o.order_number}</Link>
                  </td>
                  <td>{o.client_name}</td>
                  <td>
                    <span className="badge" style={{ background: estado.color, color: estado.textColor }}>
                      {estado.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
