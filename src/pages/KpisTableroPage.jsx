import { useCallback, useEffect, useMemo, useState } from 'react'
import RequireRole from '../components/common/RequireRole'
import AyudaModulo from '../components/common/AyudaModulo'
import { Loading, ErrorState } from '../components/common/States'
import { canViewKpisTablero } from '../utils/permissions'
import { formatoValor, kpiPorCodigo } from '../kpis/catalogo'
import { crearContexto, fetchTodasAsignaciones } from '../kpis/datos'
import { PERIODOS, resolverPeriodo } from '../kpis/periodos'
import { semaforo, puntaje, resumenColores } from '../kpis/semaforo'
import { KpiTarjeta, KpiDesconocido, DetalleKpi, tituloAsignacion, useResultadosAsignaciones } from '../components/kpis/KpiTarjeta'

// KPIs, Paso 3 — Tablero general (solo admin_general): los KPIs asignados
// (kpi_asignaciones), agrupados por persona, con puntaje general de
// cumplimiento y resumen de colores. El selector de periodo manda sobre el
// periodo de cada asignación (las "foto de hoy" no cambian). Solo lectura:
// las metas se editan por SQL hasta la Fase 2 (ver SALPER_Contexto.md).

export default function KpisTableroPage() {
  return (
    <RequireRole allow={canViewKpisTablero}>
      <Tablero />
    </RequireRole>
  )
}

const esOperadora = (a) => !a.usuario_id && !!a.parametros?.operadora_id

function Tablero() {
  const [periodoClave, setPeriodoClave] = useState('semana_anterior')
  const [ctx, setCtx] = useState(() => crearContexto())
  const [asignaciones, setAsignaciones] = useState(null)
  const [error, setError] = useState(null)
  const [detalle, setDetalle] = useState(null)

  useEffect(() => {
    let vivo = true
    setError(null)
    setAsignaciones(null)
    fetchTodasAsignaciones()
      .then((a) => vivo && setAsignaciones(a.sort((x, y) => x.etiqueta_persona.localeCompare(y.etiqueta_persona, 'es') || x.orden - y.orden)))
      .catch((e) => vivo && setError(e))
    return () => {
      vivo = false
    }
  }, [ctx])

  const periodo = useMemo(() => resolverPeriodo(periodoClave, ctx.hoy), [periodoClave, ctx])
  const periodoDe = useCallback(() => periodo, [periodo])
  const resultados = useResultadosAsignaciones(asignaciones, periodoDe, ctx)

  const actualizar = useCallback(() => setCtx(crearContexto()), [])

  // Semáforo de cada asignación ya calculada.
  const semaforos = useMemo(() => {
    const m = {}
    for (const a of asignaciones || []) {
      const kpi = kpiPorCodigo(a.kpi_codigo)
      const r = resultados[a.id]
      if (kpi && r && !r.error) m[a.id] = semaforo(kpi, a, r.valor)
    }
    return m
  }, [asignaciones, resultados])

  const total = (asignaciones || []).filter((a) => kpiPorCodigo(a.kpi_codigo)).length
  const listos = Object.keys(semaforos).length
  const pts = puntaje(Object.values(semaforos))
  const resumen = resumenColores(Object.values(semaforos))

  // Personas (con cuenta o con etiqueta) en tarjetas; operadoras en una tabla.
  const grupos = useMemo(() => {
    const m = new Map()
    for (const a of asignaciones || []) {
      if (esOperadora(a)) continue
      if (!m.has(a.etiqueta_persona)) m.set(a.etiqueta_persona, [])
      m.get(a.etiqueta_persona).push(a)
    }
    return [...m.entries()]
  }, [asignaciones])

  const operadoras = useMemo(() => {
    const m = new Map()
    for (const a of (asignaciones || []).filter(esOperadora)) {
      const id = a.parametros.operadora_id
      if (!m.has(id)) m.set(id, { id, nombre: a.etiqueta_persona, orden: a.orden, kpis: {} })
      m.get(id).kpis[a.kpi_codigo] = a
    }
    return [...m.values()].sort((x, y) => {
      const vx = resultados[x.kpis.valor_generado_semana?.id]?.valor ?? -1
      const vy = resultados[y.kpis.valor_generado_semana?.id]?.valor ?? -1
      return vy - vx || x.orden - y.orden
    })
  }, [asignaciones, resultados])

  function CeldaOperadora({ a }) {
    if (!a) return <td className="num">—</td>
    const kpi = kpiPorCodigo(a.kpi_codigo)
    const r = resultados[a.id]
    const sem = semaforos[a.id]
    return (
      <td className="num">
        <button type="button" className="kpis-link" onClick={() => setDetalle({ kpi, resultado: r, titulo: `${kpi.nombre} · ${a.etiqueta_persona}` })}>
          {!r ? '…' : r.error ? 'Error' : formatoValor(kpi, r.valor, periodo)}
        </button>
        {sem?.cuenta && <span className={`kpi-semaforo__punto kpi-semaforo--${sem.color}`} title={sem.leyenda} />}
      </td>
    )
  }

  return (
    <div className="page kpis-page">
      <div className="section-header">
        <h2 className="section-title">
          Tablero de KPIs <AyudaModulo id="kpis-tablero" />
        </h2>
        <div className="acciones-titulo">
          <button type="button" className="btn btn--ghost btn--small" onClick={actualizar}>
            Actualizar
          </button>
        </div>
      </div>

      <div className="kpis-periodos" role="group" aria-label="Periodo">
        {PERIODOS.map((p) => (
          <button key={p.clave} type="button" className={`chip${p.clave === periodoClave ? ' chip--active' : ''}`} onClick={() => setPeriodoClave(p.clave)}>
            {p.etiqueta}
          </button>
        ))}
        <span className="kpis-periodos__rango">{periodo.rango}</span>
      </div>

      {error && <ErrorState error={error} onRetry={actualizar} />}
      {!error && !asignaciones && <Loading label="Leyendo asignaciones…" />}

      {!error && asignaciones && (
        <>
          <div className="stats-grid kpis-resumen">
            <div className="stat-card">
              <span className="stat-card__label">Cumplimiento general</span>
              <span className="stat-card__value">{pts == null ? 'Sin metas definidas' : `${Math.round(pts)}`}</span>
              <span className="stat-card__hint">
                {pts == null ? 'Todos los KPIs están en observación o sin datos.' : 'Verde = 100, amarillo = 50, rojo = 0; promedio de los KPIs con meta y con datos.'}
                {listos < total ? ` Calculando ${listos} de ${total}…` : ''}
              </span>
            </div>
            <div className="stat-card kpis-conteos">
              <span className="stat-card__label">KPIs</span>
              <span className="kpis-conteos__fila"><span className="kpi-semaforo__punto kpi-semaforo--verde" /> Verde <strong>{resumen.verde}</strong></span>
              <span className="kpis-conteos__fila"><span className="kpi-semaforo__punto kpi-semaforo--amarillo" /> Amarillo <strong>{resumen.amarillo}</strong></span>
              <span className="kpis-conteos__fila"><span className="kpi-semaforo__punto kpi-semaforo--rojo" /> Rojo <strong>{resumen.rojo}</strong></span>
              <span className="kpis-conteos__fila"><span className="kpi-semaforo__punto kpi-semaforo--gris" /> En observación <strong>{resumen.observacion}</strong></span>
              {resumen.sinDatos > 0 && <span className="kpis-conteos__fila stat-card__hint">Sin datos: {resumen.sinDatos}</span>}
            </div>
          </div>

          {!asignaciones.length && <p className="stat-card__hint">No hay KPIs asignados todavía.</p>}

          {grupos.map(([persona, lista]) => (
            <section key={persona} className="kpis-grupo">
              <h3 className="kpis-grupo__titulo">{persona}</h3>
              <div className="stats-grid">
                {lista.map((a) => {
                  const kpi = kpiPorCodigo(a.kpi_codigo)
                  if (!kpi) return <KpiDesconocido key={a.id} asignacion={a} />
                  return <KpiTarjeta key={a.id} kpi={kpi} asignacion={a} resultado={resultados[a.id]} periodo={periodo} conLista />
                })}
              </div>
            </section>
          ))}

          {operadoras.length > 0 && (
            <section className="kpis-grupo">
              <h3 className="kpis-grupo__titulo">Operadoras</h3>
              <p className="stat-card__hint">Valor generado y mejora contra su promedio de 4 semanas, los mismos de Premios. Toca un número para ver cómo salió.</p>
              <div className="table-scroll">
                <table className="simple-table kpis-operadoras">
                  <thead>
                    <tr>
                      <th>Operadora</th>
                      <th className="num">Valor generado</th>
                      <th className="num">Mejora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {operadoras.map((o) => (
                      <tr key={o.id}>
                        <td>{o.nombre}</td>
                        <CeldaOperadora a={o.kpis.valor_generado_semana} />
                        <CeldaOperadora a={o.kpis.mejora_vs_4sem_pct} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {detalle && (
        <DetalleKpi
          kpi={detalle.kpi}
          resultado={detalle.resultado}
          periodo={periodo}
          titulo={detalle.titulo || tituloAsignacion(detalle.kpi)}
          conLista
          onClose={() => setDetalle(null)}
        />
      )}
    </div>
  )
}
