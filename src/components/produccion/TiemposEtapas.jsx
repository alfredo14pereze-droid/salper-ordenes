import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loading, ErrorState, EmptyState } from '../common/States'
import { fetchEtapasTerminadas } from '../../services/ordersService'
import { fetchProfiles } from '../../services/usersService'
import { ETAPA_LABELS } from '../../lib/constants'
import { getOrderPieceCount } from '../../utils/demand'
import { formatDate, formatDateTime } from '../../utils/dates'
import { formatMinutosHabiles } from '../../utils/horasHabiles'
import {
  medirEtapa,
  resumenPorEtapa,
  resumenPorOperario,
  resumenTotal,
  rangoPeriodo,
  limitesPeriodo,
  hoyTorreon,
  MOTIVO_SIN_MEDIR,
} from '../../utils/tiemposEtapas'
import ExportarBoton from '../common/ExportarBoton'
import SeccionDesplegable, { IndiceSecciones } from '../common/SeccionDesplegable'
import { useDesplegables } from '../../hooks/useDesplegables'
import { reporteVacio, textoFiltros } from '../../utils/reporte'
import { seccionesTiempos, todasLasSecciones } from '../../utils/reportesEstadisticas'

const SECCIONES = [
  { id: 'etapa', titulo: 'Por etapa' },
  { id: 'operario', titulo: 'Por operario' },
  { id: 'detalle', titulo: 'Detalle' },
]

const ORDEN_ETAPAS = ['impresion', 'sublimado', 'descosido', 'corte', 'produccion', 'reflejante', 'bordado', 'impresion_prenda', 'terminado']
const PERIODOS = [
  ['semana', 'Esta semana'],
  ['semana_pasada', 'Semana pasada'],
  ['mes', 'Este mes'],
  ['mes_pasado', 'Mes pasado'],
  ['rango', 'Rango'],
]
const SIN_OPERARIO = 'Sin operario'
const tiempo = (m) => formatMinutosHabiles(m)
const porPieza = (m) => (m == null ? '—' : `${m < 10 ? m.toFixed(1) : Math.round(m)} min`)
const etiquetaEtapa = (e) => ETAPA_LABELS[e] || e

function StatCard({ label, value, hint }) {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value">{value}</span>
      {hint && <span className="stat-card__hint">{hint}</span>}
    </div>
  )
}

function TablaResumen({ titulo, filas, nombre }) {
  return (
    <div className="table-scroll">
    <table className="stats-table">
      <thead>
        <tr>
          <th>{titulo}</th>
          <th>Terminadas</th>
          <th>Con tiempo</th>
          <th>Promedio</th>
          <th>Mediana</th>
          <th>Más rápida</th>
          <th>Más lenta</th>
          <th>Por pieza</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.clave}>
            <td>{nombre(f.clave)}</td>
            <td>{f.terminadas}</td>
            <td>{f.medidas}</td>
            <td>
              <strong>{tiempo(f.promedio)}</strong>
            </td>
            <td>{tiempo(f.mediana)}</td>
            <td>{tiempo(f.minimo)}</td>
            <td>{tiempo(f.maximo)}</td>
            <td>{porPieza(f.minutosPorPieza)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  )
}

// Datos y filtros de "Tiempos reales por etapa". Viven en la página (no en la
// sección) para que "Descargar todo" los incluya aunque la sección esté cerrada.
export function useTiemposEtapas() {
  const [periodo, setPeriodo] = useState('semana')
  const [desde, setDesde] = useState(() => rangoPeriodo('semana').desde)
  const [hasta, setHasta] = useState(() => hoyTorreon())
  const [operario, setOperario] = useState('')
  const [etapa, setEtapa] = useState('')
  const [crudas, setCrudas] = useState([])
  const [nombres, setNombres] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const rango = useMemo(() => (periodo === 'rango' ? { desde, hasta } : rangoPeriodo(periodo)), [periodo, desde, hasta])
  const rangoValido = Boolean(rango.desde && rango.hasta && rango.desde <= rango.hasta)

  useEffect(() => {
    fetchProfiles().then(({ data }) => setNombres(Object.fromEntries((data || []).map((p) => [p.id, p.full_name]))))
  }, [])

  useEffect(() => {
    if (!rangoValido) return
    let vivo = true
    setLoading(true)
    const { desdeIso, hastaIso } = limitesPeriodo(rango)
    fetchEtapasTerminadas(desdeIso, hastaIso).then(({ data, error: err }) => {
      if (!vivo) return
      setError(err || null)
      setCrudas(data || [])
      setLoading(false)
    })
    return () => {
      vivo = false
    }
  }, [rango, rangoValido])

  const todas = useMemo(
    () =>
      crudas.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        folio: r.orders?.order_number,
        cliente: r.orders?.client_name,
        etapa: r.etapa,
        operarioId: r.responsable_id || '',
        inicio: r.iniciado_en,
        fin: r.completado_en,
        piezas: getOrderPieceCount(r.orders),
        ...medirEtapa(r),
      })),
    [crudas],
  )
  const nombreOperario = (id) => (id ? nombres[id] || 'Usuario eliminado' : SIN_OPERARIO)

  const operarios = useMemo(() => [...new Set(todas.map((f) => f.operarioId))].sort((a, b) => nombreOperario(a).localeCompare(nombreOperario(b))), [todas, nombres])
  const etapas = useMemo(() => ORDEN_ETAPAS.filter((e) => todas.some((f) => f.etapa === e)), [todas])
  const filas = useMemo(
    () => todas.filter((f) => (operario === '' || f.operarioId === (operario === '-' ? '' : operario)) && (!etapa || f.etapa === etapa)),
    [todas, operario, etapa],
  )

  const total = useMemo(() => resumenTotal(filas), [filas])
  const porEtapa = useMemo(() => resumenPorEtapa(filas, ORDEN_ETAPAS), [filas])
  const porOperario = useMemo(() => resumenPorOperario(filas), [filas])
  const textoRango = rangoValido ? `${formatDate(rango.desde)} – ${formatDate(rango.hasta)}` : ''

  const nombreEtapa = (e) => etiquetaEtapa(e) + (e === 'impresion_prenda' ? ' (prenda)' : '')
  const listo = rangoValido && !loading && !error
  const porId = seccionesTiempos({
    porEtapa: listo ? porEtapa : [],
    porOperario: listo ? porOperario : [],
    filas: !listo ? [] : filas.map((f) => ({
      ...f,
      inicioTexto: f.inicio ? formatDateTime(f.inicio) : '',
      finTexto: formatDateTime(f.fin),
    })),
    etapa: nombreEtapa,
    operario: nombreOperario,
    motivo: (m) => MOTIVO_SIN_MEDIR[m],
  })
  const textoDeFiltros = textoFiltros([
    ['Fecha de término', textoRango],
    ['Operario', operario && nombreOperario(operario === '-' ? '' : operario)],
    ['Etapa', etapa && nombreEtapa(etapa)],
  ])

  return {
    periodo, setPeriodo, desde, setDesde, hasta, setHasta, operario, setOperario, etapa, setEtapa,
    operarios, etapas, filas, total, porEtapa, porOperario, nombreOperario, nombreEtapa,
    textoRango, rangoValido, loading, error, porId, textoDeFiltros,
    cargando: rangoValido && loading,
    secciones: todasLasSecciones(porId, SECCIONES),
  }
}

// V139 — Tiempos reales por etapa (sección de Estadísticas de producción).
// Sale de orden_etapas: lo que marcan las estaciones con Iniciar / Terminar.
// El tiempo es HÁBIL (8:00 a 18:00, lunes a viernes, sin descontar comida).
// Todavía no hay tiempo estándar por etapa: se muestran solo tiempos reales.
export default function TiemposEtapas({ datos }) {
  const {
    periodo, setPeriodo, desde, setDesde, hasta, setHasta, operario, setOperario, etapa, setEtapa,
    operarios, etapas, filas, total, porEtapa, porOperario, nombreOperario, nombreEtapa,
    textoRango, rangoValido, loading, error, porId, textoDeFiltros, cargando,
  } = datos
  const control = useDesplegables('tiempos-etapas', SECCIONES)
  const reporte = (titulo, secciones) => ({ titulo, subtitulo: textoDeFiltros, generado: new Date(), secciones })
  const propsSeccion = (id) => {
    const titulo = porId[id][0].titulo
    return {
      control,
      id,
      titulo: SECCIONES.find((x) => x.id === id).titulo,
      exportar: { nombreArchivo: titulo, cargando, vacio: reporteVacio({ secciones: porId[id] }), obtenerReporte: () => reporte(titulo, porId[id]) },
    }
  }

  return (
    <div className="tiempos-etapas">
      <p className="template-hint">
        Lo que marcan las estaciones con Iniciar y Terminar, por fecha en que se terminó la etapa. El tiempo es hábil: de 8:00 a 18:00, de lunes a
        viernes, sin descontar la comida. Todavía no hay tiempo estándar por etapa; aquí solo van los tiempos reales.
      </p>

      <div className="revision__barra">
        <label>
          Periodo
          <select className="input" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
            {PERIODOS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {periodo === 'rango' && (
          <>
            <label>
              Desde
              <input type="date" className="input" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" className="input" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
            </label>
          </>
        )}
        <label>
          Operario
          <select className="input" value={operario} onChange={(e) => setOperario(e.target.value)}>
            <option value="">Todos</option>
            {operarios.map((id) => (
              <option key={id || '-'} value={id || '-'}>
                {nombreOperario(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Etapa
          <select className="input" value={etapa} onChange={(e) => setEtapa(e.target.value)}>
            <option value="">Todas</option>
            {etapas.map((e) => (
              <option key={e} value={e}>
                {etiquetaEtapa(e)}
                {e === 'impresion_prenda' ? ' (prenda)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="revision__acciones">
          <ExportarBoton
            nombreArchivo="Tiempos por etapa"
            cargando={cargando}
            vacio={reporteVacio({ secciones: todasLasSecciones(porId, SECCIONES) })}
            obtenerReporte={() => reporte('Tiempos reales por etapa', todasLasSecciones(porId, SECCIONES))}
          />
        </div>
      </div>
      {textoRango && <p className="pstat-sub">{textoRango}</p>}

      {!rangoValido ? (
        <EmptyState>Elige un rango de fechas válido.</EmptyState>
      ) : loading ? (
        <Loading label="Cargando tiempos…" />
      ) : error ? (
        <ErrorState error={error} />
      ) : !filas.length ? (
        <EmptyState>No se terminó ninguna etapa en este periodo con estos filtros.</EmptyState>
      ) : (
        <>
          <div className="stats-grid">
            <StatCard label="Etapas terminadas" value={total.terminadas} />
            <StatCard label="Con tiempo medido" value={total.medidas} hint={total.sinMedir ? `${total.sinMedir} sin medir` : 'Todas'} />
            <StatCard label="Tiempo promedio" value={tiempo(total.promedio)} hint="Hábil, por etapa" />
            <StatCard label="Mediana" value={tiempo(total.mediana)} hint="La mitad tardó menos" />
          </div>
          {total.sinMedir > 0 && (
            <p className="template-hint">
              {total.sinMedir} de {total.terminadas} no entran al promedio: no se marcó Iniciar, se tocaron Iniciar y Terminar de corrido (menos de 2
              minutos), o todo se hizo fuera de horario. Para que cuenten, la estación debe tocar Iniciar al empezar la orden.
            </p>
          )}

          <IndiceSecciones control={control} />
          <SeccionDesplegable {...propsSeccion('etapa')}>
            <TablaResumen titulo="Etapa" filas={porEtapa} nombre={nombreEtapa} />
          </SeccionDesplegable>

          <SeccionDesplegable {...propsSeccion('operario')}>
            <TablaResumen titulo="Operario" filas={porOperario} nombre={nombreOperario} />
          </SeccionDesplegable>

          <SeccionDesplegable {...propsSeccion('detalle')} contador={filas.length}>
          <div className="tiempos-etapas__scroll">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Etapa</th>
                  <th>Operario</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Tiempo hábil</th>
                  <th>Piezas</th>
                  <th>Por pieza</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link to={`/orden/${f.orderId}`}>#{f.folio}</Link> <span className="tiempos-etapas__cliente">{f.cliente}</span>
                    </td>
                    <td>{etiquetaEtapa(f.etapa)}</td>
                    <td>{nombreOperario(f.operarioId)}</td>
                    <td>{f.inicio ? formatDateTime(f.inicio) : '—'}</td>
                    <td>{formatDateTime(f.fin)}</td>
                    <td>{f.minutos != null ? <strong>{tiempo(f.minutos)}</strong> : <span className="tiempos-etapas__sin">{MOTIVO_SIN_MEDIR[f.motivo]}</span>}</td>
                    <td>{f.piezas || '—'}</td>
                    <td>{f.minutos != null && f.piezas ? porPieza(f.minutos / f.piezas) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </SeccionDesplegable>
        </>
      )}
    </div>
  )
}
