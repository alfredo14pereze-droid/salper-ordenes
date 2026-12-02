import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useOrders } from '../hooks/useOrders'
import { useOrderStatusHistory } from '../hooks/useOrderStatusHistory'
import { useOrderTypes } from '../hooks/useOrderTypes'
import { computeOrderStats } from '../utils/orderStats'
import { formatDate, daysUntil } from '../utils/dates'
import TypeBadge from '../components/orders/TypeBadge'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import RequireRole from '../components/common/RequireRole'
import { canViewEstadisticas } from '../utils/permissions'
import AyudaModulo from '../components/common/AyudaModulo'
import BarraFiltros from '../components/common/BarraFiltros'
import ExportarBoton from '../components/common/ExportarBoton'
import SeccionDesplegable, { IndiceSecciones } from '../components/common/SeccionDesplegable'
import { useDesplegables } from '../hooks/useDesplegables'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { enRango, textoRango } from '../utils/filtrosUrl'
import { reporteVacio, textoFiltros } from '../utils/reporte'
import { seccionesOrdenes, todasLasSecciones } from '../utils/reportesEstadisticas'

const SECCIONES = [
  { id: 'resumen', titulo: 'Resumen' },
  { id: 'etapas', titulo: 'Tiempo promedio por etapa' },
  { id: 'tipos', titulo: 'Desglose por tipo de orden' },
  { id: 'tendencia', titulo: 'Tendencia mensual (entregadas)' },
  { id: 'atrasadas', titulo: 'Órdenes atrasadas ahora mismo' },
]

// V35: pantalla de estadísticas de producción — cuánto nos tardamos, qué
// tan seguido entregamos a tiempo y en qué etapa se atora más una orden.
// Pedido explícito del usuario ("todo lo que se te ocurra que nos pueda
// servir"); ver computeOrderStats (utils/orderStats.js) para el detalle de
// cada cálculo. Es de solo lectura — no tiene ninguna escritura, así que no
// necesita ningún RPC nuevo, solo los mismos datos que ya usa el resto de
// la app (orders + order_status_history) leídos en un par de pedidos.
function statColor(value, { good, bad }) {
  if (value === null || value === undefined) return 'var(--color-text-muted)'
  if (value >= good) return 'var(--color-good)'
  if (value <= bad) return 'var(--color-danger)'
  return 'var(--color-warning)'
}

function StatCard({ label, value, hint, color }) {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value" style={color ? { color } : undefined}>
        {value}
      </span>
      {hint && <span className="stat-card__hint">{hint}</span>}
    </div>
  )
}

export default function EstadisticasPage() {
  return (
    <RequireRole allow={canViewEstadisticas}>
      <EstadisticasPageContent />
    </RequireRole>
  )
}

// V36: solo los 3 roles admin_* (ver canViewEstadisticas) — antes de esto
// el candado solo estaba en el nav (se escondía el botón/link), ahora
// también bloquea si alguien entra directo por la URL, igual que
// Catálogos/Usuarios.
function EstadisticasPageContent() {
  const { orders, loading: loadingOrders, error: errorOrders, refresh: refreshOrders } = useOrders()
  const {
    historyByOrder,
    loading: loadingHistory,
    error: errorHistory,
    refresh: refreshHistory,
  } = useOrderStatusHistory()
  const { typesByKey } = useOrderTypes()

  const filtros = useFiltrosUrl(['tipo', 'cliente', 'desde', 'hasta'])
  const control = useDesplegables('estadisticas', SECCIONES)
  const { tipo, cliente, desde, hasta } = filtros.valores

  // Por fecha de entrega comprometida (la que la app llama "Entrega"). Todas
  // las estadísticas, también las atrasadas, se calculan solo con lo filtrado.
  const filtradas = useMemo(
    () => (orders || []).filter((o) =>
      (!tipo || o.order_type_key === tipo)
      && (!cliente || (o.client_name || '').trim() === cliente)
      && enRango(o.requested_delivery_date, desde, hasta)),
    [orders, tipo, cliente, desde, hasta]
  )
  const stats = useMemo(() => computeOrderStats(filtradas, historyByOrder), [filtradas, historyByOrder])

  const opcionesTipo = useMemo(
    () => [...new Set((orders || []).map((o) => o.order_type_key).filter(Boolean))]
      .map((key) => ({ valor: key, texto: typesByKey[key]?.label || key }))
      .sort((a, b) => a.texto.localeCompare(b.texto, 'es')),
    [orders, typesByKey]
  )
  const opcionesCliente = useMemo(
    () => [...new Set((orders || []).map((o) => (o.client_name || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map((n) => ({ valor: n, texto: n })),
    [orders]
  )

  const loading = loadingOrders || loadingHistory
  const error = errorOrders || errorHistory

  function refresh() {
    refreshOrders()
    refreshHistory()
  }

  if (loading) return <Loading label="Calculando estadísticas…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  const onTimeHint =
    stats.totalCompleted > 0 ? `${stats.onTimeCount} de ${stats.totalCompleted} entregadas` : 'Sin órdenes entregadas todavía'

  const overrunHint =
    stats.avgOverrunDays === null
      ? 'Sin estimados capturados todavía'
      : stats.avgOverrunDays <= 0
        ? `Vs. estimado de ${stats.avgEstimatedDays} días — dentro de tiempo`
        : `Vs. estimado de ${stats.avgEstimatedDays} días — nos pasamos`

  const etiquetaTipo = (key) => typesByKey[key]?.label || key || '—'
  const porId = seccionesOrdenes(stats, {
    etiquetaTipo,
    diasAtraso: (o) => Math.abs(daysUntil(o.requested_delivery_date)),
    hints: { aTiempo: onTimeHint, estimado: overrunHint },
  })
  const reporte = (titulo, secciones) => ({
    titulo,
    subtitulo: textoFiltros([['Tipo', tipo && etiquetaTipo(tipo)], ['Cliente', cliente], ['Entrega', textoRango(desde, hasta)]]),
    generado: new Date(),
    secciones,
  })
  const sinOrdenes = filtradas.length === 0
  const propsSeccion = (id, titulo = SECCIONES.find((x) => x.id === id).titulo) => ({
    control,
    id,
    titulo,
    exportar: {
      nombreArchivo: `Estadísticas - ${titulo}`,
      vacio: sinOrdenes || reporteVacio({ secciones: porId[id] }),
      obtenerReporte: () => reporte(titulo, porId[id]),
    },
  })

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Estadísticas <AyudaModulo id="estadisticas" /></h2>
        <div className="acciones-titulo">
          <button type="button" className="btn btn--ghost btn--small" onClick={refresh}>
            Actualizar
          </button>
          <ExportarBoton
            etiqueta="Descargar todo"
            nombreArchivo="Estadísticas"
            vacio={sinOrdenes}
            obtenerReporte={() => reporte('Estadísticas', todasLasSecciones(porId, SECCIONES))}
          />
        </div>
      </div>
      <p className="page-subtitle">
        Cómo vamos con los tiempos: solo cuenta lo ya completado (o ya atrasado) — no afecta ni escribe nada,
        es puro análisis de lo que ya pasó.
      </p>

      {stats.conFechaImposible.length > 0 && (
        <p className="form-error" role="alert">
          No se cuentan {stats.conFechaImposible.length === 1 ? 'esta orden porque tiene' : 'estas órdenes porque tienen'} una fecha
          imposible (año mal capturado):{' '}
          {stats.conFechaImposible.map((o, i) => (
            <span key={o.id}>{i > 0 && ', '}<Link to={`/orden/${o.id}`}>{o.order_number}</Link></span>
          ))}
          . Corrígela en la orden o avisa a quien administra el sistema.
        </p>
      )}
      <BarraFiltros
        filtros={filtros}
        busqueda={null}
        selects={[
          { nombre: 'tipo', etiqueta: 'Tipo de orden', opciones: opcionesTipo },
          { nombre: 'cliente', etiqueta: 'Cliente', opciones: opcionesCliente },
        ]}
        fechas={{ desde: 'desde', hasta: 'hasta', etiqueta: 'Entrega' }}
        mostrando={filtradas.length}
        total={orders.length}
      />
      <IndiceSecciones control={control} />

      <SeccionDesplegable {...propsSeccion('resumen')}>
      <div className="stats-grid">
        <StatCard label="Órdenes entregadas" value={stats.totalCompleted} hint="con datos suficientes para medir" />
        <StatCard
          label="Entregadas a tiempo"
          value={stats.onTimePct === null ? '—' : `${stats.onTimePct}%`}
          hint={onTimeHint}
          color={statColor(stats.onTimePct, { good: 80, bad: 60 })}
        />
        <StatCard
          label="Tiempo promedio de producción"
          value={stats.avgProductionDays === null ? '—' : `${stats.avgProductionDays} días`}
          hint="desde que se crea hasta que se completa"
        />
        <StatCard
          label="Estimado vs. real"
          value={
            stats.avgOverrunDays === null
              ? '—'
              : `${stats.avgOverrunDays > 0 ? '+' : ''}${stats.avgOverrunDays} días`
          }
          hint={overrunHint}
          color={
            stats.avgOverrunDays === null
              ? undefined
              : stats.avgOverrunDays <= 0
                ? 'var(--color-good)'
                : 'var(--color-danger)'
          }
        />
        <StatCard
          label="Atrasadas ahora mismo"
          value={stats.overdueOrders.length}
          hint={`de ${stats.activeCount} órdenes activas`}
          color={stats.overdueOrders.length > 0 ? 'var(--color-danger)' : 'var(--color-good)'}
        />
      </div>
      </SeccionDesplegable>

      <SeccionDesplegable {...propsSeccion('etapas')}>
        {stats.maxStageAvgDays === 0 ? (
          <EmptyState>Todavía no hay suficiente historial de cambios de estado para medir esto.</EmptyState>
        ) : (
          <div className="stage-bars">
            {stats.stageBreakdown.map((s) => (
              <div key={s.key} className="stage-bar-row">
                <span className="stage-bar-row__label">{s.label}</span>
                <div className="stage-bar-row__track">
                  <div
                    className="stage-bar-row__fill"
                    style={{ width: `${s.avgDays ? Math.max((s.avgDays / stats.maxStageAvgDays) * 100, 4) : 0}%` }}
                  />
                </div>
                <span className="stage-bar-row__value">{s.avgDays === null ? '—' : `${s.avgDays} d`}</span>
              </div>
            ))}
          </div>
        )}
      </SeccionDesplegable>

      <SeccionDesplegable {...propsSeccion('tipos')}>
        {stats.typeBreakdown.length === 0 ? (
          <EmptyState>Todavía no hay órdenes entregadas para desglosar por tipo.</EmptyState>
        ) : (
          <div className="table-scroll">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Entregadas</th>
                  <th>% a tiempo</th>
                  <th>Promedio días</th>
                </tr>
              </thead>
              <tbody>
                {stats.typeBreakdown.map((t) => (
                  <tr key={t.key}>
                    <td><TypeBadge type={typesByKey[t.key]} /></td>
                    <td>{t.count}</td>
                    <td style={{ color: statColor(t.onTimePct, { good: 80, bad: 60 }) }}>{t.onTimePct}%</td>
                    <td>{t.avgDays} días</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SeccionDesplegable>

      <SeccionDesplegable {...propsSeccion('tendencia')}>
        {stats.monthlyTrend.length === 0 ? (
          <EmptyState>Todavía no hay órdenes entregadas para ver la tendencia.</EmptyState>
        ) : (
          <div className="month-bars">
            {stats.monthlyTrend.map((m) => (
              <div key={m.key} className="month-bar">
                <div className="month-bar__track">
                  <div
                    className="month-bar__fill"
                    style={{ height: `${Math.max((m.count / stats.maxMonthlyCount) * 100, 6)}%` }}
                  />
                </div>
                <span className="month-bar__count">{m.count}</span>
                <span className="month-bar__label">{m.label}</span>
                <span className="month-bar__pct" style={{ color: statColor(m.onTimePct, { good: 80, bad: 60 }) }}>
                  {m.onTimePct}% a tiempo
                </span>
              </div>
            ))}
          </div>
        )}
      </SeccionDesplegable>

      <SeccionDesplegable {...propsSeccion('atrasadas')} contador={stats.overdueOrders.length}>
        {stats.overdueOrders.length === 0 ? (
          <EmptyState>Ninguna orden activa está atrasada en este momento 🎉</EmptyState>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {stats.overdueOrders.map((o) => {
              const days = Math.abs(daysUntil(o.requested_delivery_date))
              return (
                <Link
                  key={o.id}
                  to={`/orden/${o.id}`}
                  className="card"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', minWidth: 0 }}>
                    <b>#{o.order_number}</b>
                    <span style={{ color: 'var(--color-text-muted)' }}>{o.client_name}</span>
                    <TypeBadge type={typesByKey[o.order_type_key]} />
                  </div>
                  <span style={{ color: 'var(--color-danger)', fontWeight: 600 }}>
                    Atrasada {days} día{days === 1 ? '' : 's'} · entrega {formatDate(o.requested_delivery_date)}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </SeccionDesplegable>
    </div>
  )
}
