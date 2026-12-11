import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { kpiPorCodigo } from '../../kpis/catalogo'
import { crearContexto, fetchMisAsignaciones } from '../../kpis/datos'
import { periodoDeAsignacion } from '../../kpis/periodos'
import AyudaModulo from '../common/AyudaModulo'
import { KpiTarjeta, KpiDesconocido, useResultadosAsignaciones } from './KpiTarjeta'

// KPIs, Paso 3 — "Mis KPIs": sección arriba del inicio de cada usuario con
// asignaciones activas (kpi_asignaciones.usuario_id = su cuenta). Si no tiene,
// no se muestra nada. Con "Ver como" no se muestra (serían los KPIs de quien
// está viendo, no los del rol simulado).

export default function MisKpis({ angosto = false }) {
  const { user, viewAsRole } = useAuth()
  const [asignaciones, setAsignaciones] = useState(null)
  const [cual, setCual] = useState('actual')
  const [ctx, setCtx] = useState(null)

  useEffect(() => {
    let vivo = true
    if (!user?.id || viewAsRole) return undefined
    fetchMisAsignaciones(user.id)
      .then((a) => {
        if (!vivo) return
        setAsignaciones(a)
        if (a.length) setCtx(crearContexto())
      })
      // Sin la tabla (o sin red), el inicio sigue igual: la sección no sale.
      .catch(() => vivo && setAsignaciones([]))
    return () => {
      vivo = false
    }
  }, [user?.id, viewAsRole])

  const periodoDe = useCallback((a) => periodoDeAsignacion(a, cual, ctx?.hoy), [cual, ctx])
  const resultados = useResultadosAsignaciones(asignaciones, periodoDe, ctx)
  const hayPeriodo = useMemo(() => (asignaciones || []).some((a) => a.periodo !== 'actual'), [asignaciones])

  if (viewAsRole || !asignaciones?.length) return null

  return (
    <section className={`mis-kpis${angosto ? ' mis-kpis--angosto' : ''}`} aria-label="Mis KPIs">
      <div className="mis-kpis__cabeza">
        <h2 className="section-title">
          Mis KPIs <AyudaModulo id="mis-kpis" />
        </h2>
        {hayPeriodo && (
          <div className="kpis-periodos kpis-periodos--chico" role="group" aria-label="Periodo">
            <button type="button" className={`chip${cual === 'actual' ? ' chip--active' : ''}`} onClick={() => setCual('actual')}>
              Ahora
            </button>
            <button type="button" className={`chip${cual === 'anterior' ? ' chip--active' : ''}`} onClick={() => setCual('anterior')}>
              Anterior
            </button>
          </div>
        )}
      </div>
      <div className="stats-grid mis-kpis__grid">
        {asignaciones.map((a) => {
          const kpi = kpiPorCodigo(a.kpi_codigo)
          if (!kpi) return <KpiDesconocido key={a.id} asignacion={a} />
          const periodo = periodoDe(a)
          return (
            <div key={a.id} className="mis-kpis__item">
              <KpiTarjeta kpi={kpi} asignacion={a} resultado={resultados[a.id]} periodo={periodo} />
              {kpi.periodo_default !== 'actual' && a.periodo !== 'actual' && <span className="mis-kpis__periodo">{periodo.rango}</span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}
