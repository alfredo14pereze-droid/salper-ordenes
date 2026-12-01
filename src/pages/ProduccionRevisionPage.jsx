import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideNombre } from '../utils/buscarPorNombre'
import { textoRango } from '../utils/filtrosUrl'
import ExportarBoton from '../components/common/ExportarBoton'
import { reporteRevision } from '../utils/reportesPantallas'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import RequireRole from '../components/common/RequireRole'
import { Loading, ErrorState } from '../components/common/States'
import { useAuth } from '../contexts/AuthContext'
import { canViewProduccionMontos, esFabricaSoloLectura } from '../utils/permissions'
import {
  listarSemanas,
  revisionSemana,
  cerrarSemana,
  aprobarSemana,
  reabrirSemana,
  fetchRegistrosOperadora,
} from '../services/produccionService'
import { textoMejora, textoVs, etiquetaPocasSemanas, baseMejora, esPromedio } from '../utils/produccionMejora'
import AyudaModulo from '../components/common/AyudaModulo'

// V69 — Revisión y aprobación semanal (admin_general / admin_fabrica). Terminología:
// "valor generado" (NO es el sueldo). Todo el cálculo viene del servidor
// (prod_revision_semana); aquí solo se muestra. Semana aprobada = congelada.
export default function ProduccionRevisionPage() {
  return (
    <RequireRole allow={canViewProduccionMontos}>
      <Revision />
    </RequireRole>
  )
}

const money = (n) => (n == null ? '—' : Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }))
const dt = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
}
const ESTADO = { abierta: 'Abierta', en_revision: 'En revisión', aprobada: 'Aprobada' }

function Revision() {
  const { role } = useAuth()
  const esGeneral = role === 'admin_general'
  const soloLectura = esFabricaSoloLectura(role)
  const [semanas, setSemanas] = useState([])
  // La semana va aparte: "Limpiar filtros" no la cambia.
  const enUrl = useFiltrosUrl(['semana'])
  const [semanaId, setSemanaId] = useState(() => enUrl.valores.semana || null)
  const filtros = useFiltrosUrl(['q', 'estado'])
  const { q: filtroOperador, estado: fEstado } = filtros.valores
  const [filas, setFilas] = useState([])
  const [prevTotal, setPrevTotal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingDetalle, setLoadingDetalle] = useState(false)
  const [error, setError] = useState(null)
  const [accionError, setAccionError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [abierta, setAbierta] = useState(null) // operadora expandida
  const [registros, setRegistros] = useState([])
  const [refresco, setRefresco] = useState(0)
  // V115 — pedido del usuario: poder buscar a un operador específico dentro
  // de la semana (por nombre o número) sin tener que recorrer toda la tabla.
  // Solo filtra la tabla de detalle; los totales de arriba siguen siendo los
  // de la semana completa.

  const cargarSemanas = useCallback(async (mantener) => {
    const { data, error: err } = await listarSemanas(40)
    if (err) return setError(err)
    setSemanas(data || [])
    setSemanaId((actual) => {
      if (mantener && actual && (data || []).some((s) => s.id === actual)) return actual
      const pendiente = (data || []).find((s) => s.estado !== 'aprobada')
      return (pendiente || (data || [])[0])?.id || null
    })
    setLoading(false)
  }, [])

  useEffect(() => {
    cargarSemanas(true) // respeta la semana que traía la liga
  }, [cargarSemanas])

  const semana = useMemo(() => semanas.find((s) => s.id === semanaId) || null, [semanas, semanaId])
  const filasFiltradas = useMemo(() => {
    return filas.filter((f) => coincideNombre(filtroOperador, f.nombre, f.numero_operadora))
  }, [filas, filtroOperador])
  // Semana APROBADA inmediatamente anterior (misma regla del motor).
  const semanaAnterior = useMemo(() => {
    if (!semana) return null
    return semanas.filter((s) => s.estado === 'aprobada' && s.fecha_inicio < semana.fecha_inicio).sort((a, b) => (a.fecha_inicio < b.fecha_inicio ? 1 : -1))[0] || null
  }, [semanas, semana])

  useEffect(() => {
    if (!semanaId) return
    let vivo = true
    setLoadingDetalle(true)
    setAbierta(null)
    Promise.all([revisionSemana(semanaId), semanaAnterior ? revisionSemana(semanaAnterior.id) : Promise.resolve({ data: null })]).then(([a, b]) => {
      if (!vivo) return
      if (a.error) setError(a.error)
      else setFilas(a.data || [])
      setPrevTotal(b.data ? b.data.reduce((s, r) => s + Number(r.total_premio || 0), 0) : null)
      setLoadingDetalle(false)
    })
    return () => {
      vivo = false
    }
  }, [semanaId, semanaAnterior, refresco])

  async function accion(fn, confirmar, ...args) {
    if (confirmar && !window.confirm(confirmar)) return
    setBusy(true)
    setAccionError(null)
    const { error: err } = await fn(semanaId, ...args)
    setBusy(false)
    if (err) return setAccionError(err.message)
    await cargarSemanas(true)
    setRefresco((n) => n + 1)
  }

  async function reabrir() {
    const motivo = window.prompt('Motivo para reabrir esta semana (se guarda en las notas):')
    if (!motivo || !motivo.trim()) return
    accion(reabrirSemana, null, motivo.trim())
  }

  async function verRegistros(f) {
    if (abierta === f.operadora_id) return setAbierta(null)
    setAbierta(f.operadora_id)
    setRegistros([])
    const { data } = await fetchRegistrosOperadora(semanaId, f.operadora_id)
    setRegistros(data || [])
  }

  if (loading) return <Loading label="Cargando semanas…" />
  if (error) return <ErrorState error={error} onRetry={() => window.location.reload()} />
  if (!semana) return <p className="page">Todavía no hay semanas de producción.</p>

  const totalPremios = filas.reduce((s, r) => s + Number(r.total_premio || 0), 0)
  const totalValor = filas.reduce((s, r) => s + Number(r.valor_generado || 0), 0)
  const delta = prevTotal == null ? null : totalPremios - prevTotal
  const congelada = filas.length > 0 && filas[0].congelada

  // Con el detalle por operación de quienes se ven; si una consulta falla, no
  // se arma el archivo (saldría incompleto sin que se note).
  async function obtenerReporte() {
    const registrosDe = semana.importada ? [] : await Promise.all(filasFiltradas.map(async (f) => {
      const { data, error: err } = await fetchRegistrosOperadora(semanaId, f.operadora_id)
      if (err) throw err
      return { operadora: f.nombre, filas: data || [] }
    }))
    const deTodas = 'de toda la semana'
    return reporteRevision(filasFiltradas, registrosDe, {
      filtros: [
        ['Semana', textoRango(semana.fecha_inicio, semana.fecha_fin)],
        ['Estado', ESTADO[semana.estado]],
        ['Operador', filtroOperador.trim()],
      ],
      kpis: [
        { etiqueta: 'Total de premios ($)', valor: totalPremios, nota: deTodas },
        { etiqueta: 'Personas evaluadas', valor: filas.length, nota: deTodas },
        { etiqueta: 'Valor generado ($)', valor: totalValor, nota: deTodas },
        { etiqueta: 'Premios de la semana anterior ($)', valor: prevTotal, nota: prevTotal == null ? 'Sin semana anterior' : '' },
      ],
      base: baseMejora,
      mejora: textoMejora,
      comparado: textoVs,
    })
  }

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">Revisión de producción <AyudaModulo id="produccion-revision" /></h2>
        <ExportarBoton compacto nombreArchivo="Revisión de producción" cargando={loadingDetalle} vacio={filasFiltradas.length === 0} obtenerReporte={obtenerReporte} />
      </div>
      <p className="template-hint">Valor generado = lo que produjo cada operadora (no es su sueldo). Con él se calculan los premios.</p>

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar operadora (nombre o número)…"
        selects={[{ nombre: 'estado', etiqueta: 'Semanas', todos: 'Todas', opciones: Object.entries(ESTADO).map(([valor, texto]) => ({ valor, texto })) }]}
        mostrando={filasFiltradas.length}
        total={filas.length}
      />
      <div className="revision__barra">
        <label>
          Semana
          <select className="input" value={semanaId || ''} onChange={(e) => { setSemanaId(e.target.value); enUrl.poner({ semana: e.target.value }) }}>
            {/* La semana elegida siempre está en la lista, aunque no sea de ese estado. */}
            {semanas.filter((s) => !fEstado || s.estado === fEstado || s.id === semanaId).map((s) => (
              <option key={s.id} value={s.id}>
                {dt(s.fecha_inicio)} – {dt(s.fecha_fin)} · {ESTADO[s.estado]}
                {s.importada ? ' (Excel)' : ''}
              </option>
            ))}
          </select>
        </label>
        <span className={`badge revision__estado revision__estado--${semana.estado}`}>{ESTADO[semana.estado]}</span>
        <div className="revision__acciones">
          {!soloLectura && semana.estado === 'abierta' && (
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => accion(cerrarSemana, 'Al pasar a revisión se bloquea la captura de Juanis. ¿Continuar?')}
            >
              Pasar a revisión
            </button>
          )}
          {!soloLectura && semana.estado === 'en_revision' && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || filas.length === 0}
              onClick={() => accion(aprobarSemana, `¿Aprobar la semana ${dt(semana.fecha_inicio)} – ${dt(semana.fecha_fin)}? Total de premios ${money(totalPremios)}. Quedará congelada.`)}
            >
              Aprobar semana
            </button>
          )}
          {!soloLectura && semana.estado === 'aprobada' && !semana.importada && esGeneral && (
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={reabrir}>
              Reabrir…
            </button>
          )}
        </div>
      </div>
      {accionError && <p className="form-error">{accionError}</p>}
      {semana.estado === 'abierta' && <p className="template-hint">Semana abierta: la captura sigue disponible. Esto es solo una vista previa.</p>}
      {congelada && <p className="template-hint">Semana aprobada: los premios están congelados.</p>}

      <div className="revision__resumen">
        <div>
          <span>Total de premios</span>
          <b>{money(totalPremios)}</b>
        </div>
        <div>
          <span>Personas evaluadas</span>
          <b>{filas.length}</b>
        </div>
        <div>
          <span>Valor generado (total)</span>
          <b>{money(totalValor)}</b>
        </div>
        <div>
          <span>Semana anterior{semanaAnterior ? ` (${dt(semanaAnterior.fecha_inicio)} – ${dt(semanaAnterior.fecha_fin)})` : ''}</span>
          <b>
            {prevTotal == null ? 'Sin semana anterior' : money(prevTotal)}
            {delta != null && (
              <small className={delta > 0 ? 'revision__sube' : delta < 0 ? 'revision__baja' : ''}>
                {' '}
                {delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {money(Math.abs(delta))}
              </small>
            )}
          </b>
        </div>
      </div>

      {loadingDetalle ? (
        <Loading label="Calculando…" />
      ) : filas.length === 0 ? (
        <p className="template-hint">No hay datos en esta semana.</p>
      ) : (
        <div className="revision__tabla-wrap">
          {filasFiltradas.length === 0 ? (
            <p className="template-hint">Nadie coincide con "{filtroOperador}".</p>
          ) : (
          <div className="table-scroll">
          <table className="simple-table revision__tabla">
            <thead>
              <tr>
                <th>Lugar</th>
                <th>Operadora</th>
                <th>Valor generado</th>
                <th>{filas.some(esPromedio) ? 'Base (promedio)' : 'Semana anterior'}</th>
                <th>Mejora</th>
                <th>Bono meta</th>
                <th>Bono lugar</th>
                <th>Bono mejora</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {filasFiltradas.map((f) => (
                <Fragment key={f.operadora_id}>
                  <tr className="revision__fila" onClick={() => verRegistros(f)}>
                    <td>{f.lugar}</td>
                    <td>
                      {f.numero_operadora ?? '—'} · {f.nombre}
                    </td>
                    <td>{money(f.valor_generado)}</td>
                    <td>{money(baseMejora(f))}</td>
                    <td>
                      {textoMejora(f)}
                      {etiquetaPocasSemanas(f) && <span className="badge revision__pocas">{etiquetaPocasSemanas(f)}</span>}
                      <small className="revision__vs">{textoVs(f)}</small>
                    </td>
                    <td>{money(f.bono_meta)}</td>
                    <td>{money(f.bono_lugar)}</td>
                    <td>{money(f.bono_mejora)}</td>
                    <td>
                      <b>{money(f.total_premio)}</b>
                    </td>
                  </tr>
                  {abierta === f.operadora_id && (
                    <tr>
                      <td colSpan={9} className="revision__detalle">
                        {semana.importada ? (
                          <span className="template-hint">Semana importada del Excel: no tiene detalle por operación.</span>
                        ) : registros.length === 0 ? (
                          <span className="template-hint">Sin registros esta semana.</span>
                        ) : (
                          <div className="table-scroll">
                          <table className="simple-table">
                            <thead>
                              <tr>
                                <th>Fecha</th>
                                <th>Folio</th>
                                <th>Operación</th>
                                <th>Piezas</th>
                                <th>Valor</th>
                              </tr>
                            </thead>
                            <tbody>
                              {registros.map((r) => (
                                <tr key={r.id}>
                                  <td>{dt(r.fecha)}</td>
                                  <td>{r.folio_operacion}</td>
                                  <td>
                                    {r.prod_operaciones?.prenda} · {r.prod_operaciones?.parte} · {r.prod_operaciones?.operacion}
                                  </td>
                                  <td>{r.piezas}</td>
                                  <td>{money(r.valor)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          </div>
          )}
        </div>
      )}
      {semana.notas && <p className="template-hint" style={{ whiteSpace: 'pre-line' }}>{semana.notas}</p>}
    </div>
  )
}
