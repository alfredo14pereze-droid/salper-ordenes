import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import RequireRole from '../components/common/RequireRole'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import AyudaModulo from '../components/common/AyudaModulo'
import BarraFiltros from '../components/common/BarraFiltros'
import ExportarBoton from '../components/common/ExportarBoton'
import CapturaRapida from '../components/caja/CapturaRapida'
import TablaMovimientos from '../components/caja/TablaMovimientos'
import PanelArqueo from '../components/caja/PanelArqueo'
import HistorialArqueos from '../components/caja/HistorialArqueos'
import MovimientoModal from '../components/caja/MovimientoModal'
import { useAuth } from '../contexts/AuthContext'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { canAbrirCaja, canUsarCajaChica, canUsarCajaFuerte, canVerCajaChica } from '../utils/permissions'
import { conceptosUsados, dinero, filtrarMovimientos, movimientoDeDiferencia, reporteCajaChica, saldoDisponible, totalesMovimientos } from '../utils/cajaChica'
import { crearMovimientoCaja, editarMovimientoCaja, eliminarMovimientoCaja, fetchArqueosCaja, fetchMovimientosCaja, fetchNombresCaja, guardarArqueoCaja } from '../services/cajaChicaService'
import '../components/caja/cajaChica.css'

const CLAVE_ORDEN = 'salper:caja:invertido'
function ordenGuardado() {
  try { return localStorage.getItem(CLAVE_ORDEN) === '1' } catch { return false }
}

// V229 — Caja Chica (reemplaza el Google Sheet). Con caja.usar se captura; con
// caja.ver (V230) solo se mira: la base rechaza cualquier escritura.
// V236 — segunda pestaña, Caja Fuerte (?caja=fuerte): otro libro, con su propio
// permiso (caja.fuerte) y sin arqueo.
const CAJAS = [
  { clave: 'chica', titulo: 'Caja Chica', libro: 'caja_chica', ayuda: 'caja-chica', conArqueo: true, ver: canVerCajaChica, usar: canUsarCajaChica },
  { clave: 'fuerte', titulo: 'Caja Fuerte', libro: 'caja_fuerte', ayuda: 'caja-fuerte', conArqueo: false, ver: canUsarCajaFuerte, usar: canUsarCajaFuerte },
]

export default function CajaChicaPage() {
  return (
    <RequireRole allow={canAbrirCaja}>
      <Cajas />
    </RequireRole>
  )
}

function Cajas() {
  const { role } = useAuth()
  const [params, setParams] = useSearchParams()
  const permitidas = CAJAS.filter((c) => c.ver(role))
  const caja = permitidas.find((c) => c.clave === params.get('caja')) || permitidas[0]
  // Al cambiar de caja se quitan los filtros: eran de la otra.
  const pestanas = permitidas.length > 1 && (
    <div className="notas-pestanas" role="tablist" aria-label="Cajas">
      {permitidas.map((c) => (
        <button key={c.clave} type="button" role="tab" aria-selected={c === caja} className={'notas-pestana' + (c === caja ? ' notas-pestana--activa' : '')}
          onClick={() => c !== caja && setParams(c.clave === 'chica' ? {} : { caja: c.clave }, { replace: true })}>
          {c.titulo}
        </button>
      ))}
    </div>
  )
  // `key`: cada caja monta su propio estado, nada se mezcla entre las dos.
  return <LibroCaja key={caja.clave} caja={caja} soloVer={!caja.usar(role)} pestanas={pestanas} />
}

function LibroCaja({ caja, soloVer, pestanas }) {
  const { libro, titulo, conArqueo } = caja
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState(null)
  const [nombres, setNombres] = useState({})
  const [invertido, setInvertido] = useState(ordenGuardado)
  const [enfocar, setEnfocar] = useState({})
  const [editando, setEditando] = useState(null)
  const [guardando, setGuardando] = useState(0)
  const [fallidos, setFallidos] = useState([]) // capturas que la base no aceptó
  const [arqueos, setArqueos] = useState(null)
  const [errorArqueos, setErrorArqueos] = useState(null)
  const [borrador, setBorrador] = useState(null) // diferencia del arqueo, lista para revisar
  const filtros = useFiltrosUrl(['q', 'desde', 'hasta'])
  const turno = useRef(0)
  const cola = useRef(Promise.resolve())
  const clave = useRef(0)

  // Solo cuenta la última lectura: una lenta no puede pisar a una más nueva.
  const cargar = useCallback(async (foco) => {
    const mio = ++turno.current
    const { data, error: err } = await fetchMovimientosCaja(libro)
    if (mio !== turno.current) return
    setError(err)
    if (err) return
    setFilas(data)
    if (foco) setEnfocar(foco)
  }, [libro])

  const cargarArqueos = useCallback(async () => {
    const { data, error: err } = await fetchArqueosCaja()
    setErrorArqueos(err)
    if (!err) setArqueos(data)
  }, [])

  useEffect(() => {
    cargar({})
    if (conArqueo) cargarArqueos()
    fetchNombresCaja().then(({ data }) => data && setNombres(data))
  }, [cargar, cargarArqueos, conArqueo])

  // Uno tras otro, para que `orden` quede como se capturó.
  function guardar(mov) {
    const k = ++clave.current
    setGuardando((n) => n + 1)
    cola.current = cola.current.then(async () => {
      let res
      try { res = await crearMovimientoCaja(libro, mov) } catch (e) { res = { error: e } }
      setGuardando((n) => n - 1)
      if (res.error) setFallidos((l) => [...l, { k, mov, mensaje: res.error.message }])
      else cargar({ id: res.data?.id })
    })
  }

  // Espera a las capturas pendientes: el saldo de la foto debe incluirlas.
  async function guardarArqueo(arqueo) {
    await cola.current
    let res
    try { res = await guardarArqueoCaja(arqueo) } catch (e) { res = { error: e } }
    if (res.error) return { error: res.error }
    setArqueos((l) => [res.data, ...(l || [])])
    cargar() // por si otra persona capturó algo mientras se contaba
    return res
  }

  const quitarFallido = (k) => setFallidos((l) => l.filter((f) => f.k !== k))

  async function editar(id, mov) {
    const { error: err } = await editarMovimientoCaja(libro, id, mov)
    if (err) return err
    setEditando(null)
    cargar()
    return null
  }

  async function eliminar(id) {
    const { error: err } = await eliminarMovimientoCaja(libro, id)
    if (err) return err
    setEditando(null)
    cargar()
    return null
  }

  function invertir() {
    const v = !invertido
    setInvertido(v)
    setEnfocar({})
    try { localStorage.setItem(CLAVE_ORDEN, v ? '1' : '0') } catch { /* solo no se recuerda */ }
  }

  const todas = useMemo(() => filas || [], [filas])
  const visibles = useMemo(() => filtrarMovimientos(todas, filtros.valores), [todas, filtros.valores])
  const totales = useMemo(() => totalesMovimientos(visibles), [visibles])
  const conceptos = useMemo(() => conceptosUsados(todas), [todas])
  const { q, desde, hasta } = filtros.valores
  const recienOculto = enfocar.id && filtros.hayActivos && !visibles.some((m) => m.id === enfocar.id) && todas.some((m) => m.id === enfocar.id)

  return (
    <div className="page caja">
      {pestanas}
      <div className="section-header">
        <h2 className="section-title">{titulo} <AyudaModulo id={caja.ayuda} /></h2>
        <div className="acciones-titulo">
          <button type="button" className="btn btn--ghost btn--small" onClick={invertir}>{invertido ? 'Más reciente abajo' : 'Más reciente arriba'}</button>
          <ExportarBoton compacto soloExcel nombreArchivo={titulo} cargando={!filas} vacio={visibles.length === 0}
            obtenerReporte={() => reporteCajaChica(visibles, [['Búsqueda', q.trim()], ['Desde', desde], ['Hasta', hasta]], titulo)} />
        </div>
      </div>

      {error && <ErrorState error={error} onRetry={() => cargar()} />}
      {!filas ? (!error && <Loading />) : (
        <>
          <div className="caja-resumen">
            <div className="card caja-saldo">
              <span>Saldo disponible</span>
              <strong>{dinero(saldoDisponible(todas))}</strong>
              {guardando > 0 && <small role="status">Guardando…</small>}
              {error && <small className="caja-error">Puede no estar al día</small>}
            </div>
            <div className="card caja-total"><span>Total cargos</span><strong className="caja-cargo">{dinero(totales.cargos)}</strong></div>
            <div className="card caja-total"><span>Total depósitos</span><strong className="caja-deposito">{dinero(totales.depositos)}</strong></div>
            <p className="caja-resumen__nota">{filtros.hayActivos ? 'Totales de lo filtrado. El saldo siempre es el real.' : 'Totales de todos los movimientos, sin el saldo inicial.'}</p>
          </div>

          {soloVer
            ? <p className="caja-resumen__nota">Solo vista: puedes consultar y descargar, no hacer cambios.</p>
            : <CapturaRapida conceptos={conceptos} borrador={borrador} onGuardar={guardar} />}

          {fallidos.map(({ k, mov, mensaje }) => (
            <div key={k} className="caja-fallido" role="alert">
              <p><strong>No se confirmó:</strong> {mov.concepto} · {mov.tipo === 'cargo' ? 'cargo' : 'depósito'} de {dinero(mov.monto)}. {mensaje} Antes de reintentar, revisa que no esté ya en la tabla.</p>
              <button type="button" className="btn btn--secondary btn--small" onClick={() => { quitarFallido(k); guardar(mov) }}>Reintentar</button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => quitarFallido(k)}>Descartar</button>
            </div>
          ))}

          <div className={'caja-cuerpo' + (conArqueo ? '' : ' caja-cuerpo--sin-arqueo')}>
          <div className="caja-libro">
          <BarraFiltros filtros={filtros} placeholder="Buscar concepto…" fechas={{ desde: 'desde', hasta: 'hasta' }} mostrando={visibles.length} total={todas.length} />
          {recienOculto && <p className="caja-aviso" role="status">El movimiento se guardó, pero los filtros no lo muestran.</p>}

          {visibles.length === 0
            ? <EmptyState>{todas.length === 0 ? 'Todavía no hay movimientos.' : 'No hay movimientos con estos filtros.'}</EmptyState>
            : <TablaMovimientos filas={visibles} invertido={invertido} enfocar={enfocar} onEditar={soloVer ? null : setEditando} />}
          </div>
          {conArqueo && <aside className="caja-lado">
            {errorArqueos && <ErrorState error={errorArqueos} onRetry={cargarArqueos} />}
            {!arqueos ? (!errorArqueos && <Loading />) : (
              <PanelArqueo soloVer={soloVer} ultimo={arqueos[0]} nombres={nombres} saldo={saldoDisponible(todas)} onGuardar={guardarArqueo}
                onRegistrarDiferencia={(d) => setBorrador(movimientoDeDiferencia(d, format(new Date(), 'yyyy-MM-dd')))} />
            )}
          </aside>}
          {conArqueo && arqueos && <HistorialArqueos soloVer={soloVer} arqueos={arqueos} nombres={nombres} />}
          </div>
        </>
      )}

      {!soloVer && editando && <MovimientoModal key={editando.id} movimiento={editando} nombres={nombres} onEditar={editar} onEliminar={eliminar} onClose={() => setEditando(null)} />}
    </div>
  )
}
