import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideNombre } from '../utils/buscarPorNombre'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import RequireInventarioAccess from '../components/common/RequireInventarioAccess'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import { useInventarioCatalogos } from '../hooks/useInventario'
import { fetchReporteMovimientos } from '../services/inventarioService'
import { formatTalla } from '../utils/inventarioTallas'
import ExportarBoton from '../components/common/ExportarBoton'
import { textoRango } from '../utils/filtrosUrl'
import { avisoTope } from '../utils/reporte'
import { reporteMovimientosInventario } from '../utils/reportesPantallas'
import AyudaModulo from '../components/common/AyudaModulo'

// V119 — Reporte global de movimientos: a diferencia del historial por
// artículo (HistorialModal, un folio/talla a la vez), esta pantalla junta
// TODOS los movimientos (entradas/salidas/ajustes/conteos, cualquier
// sección) en un rango de fechas, para revisar de un vistazo qué pasó hoy,
// esta semana, este mes, etc. Mismo público que ya ve Inventario — no es
// información nueva, solo la junta y filtra (ver schema_v119).

const TIPO_LABEL = { entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste', conteo: 'Conteo' }

function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
function toInputValue(d) {
  const x = startOfDay(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
function fromInputValue(s) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function formatFecha(value) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function InventarioMovimientosPage() {
  return (
    <RequireInventarioAccess>
      <InventarioMovimientosContent />
    </RequireInventarioAccess>
  )
}

function InventarioMovimientosContent() {
  const { secciones, ubicaciones, loading: loadingCatalogos } = useInventarioCatalogos()
  const hoy = useMemo(() => new Date(), [])
  const filtros = useFiltrosUrl(['q', 'tipo', 'seccion', 'almacen', 'rango', 'desde', 'hasta'])
  const { q, tipo, seccion: seccionId, almacen: ubicacionId } = filtros.valores
  const rangoModo = filtros.valores.rango || 'hoy' // 'hoy' | 'semana' | 'mes' | 'custom'
  // Con un extremo vacío se usa el otro (o hoy): siempre hay un rango cerrado.
  const customDesde = filtros.valores.desde || filtros.valores.hasta || toInputValue(hoy)
  const customHasta = filtros.valores.hasta || (customDesde > toInputValue(hoy) ? customDesde : toInputValue(hoy))

  const { desde, hasta } = useMemo(() => {
    if (rangoModo === 'hoy') {
      const d = startOfDay(hoy)
      return { desde: d, hasta: addDays(d, 1) }
    }
    if (rangoModo === 'semana') {
      const d = startOfDay(hoy)
      return { desde: addDays(d, -6), hasta: addDays(d, 1) }
    }
    if (rangoModo === 'mes') {
      const d = startOfDay(hoy)
      return { desde: new Date(d.getFullYear(), d.getMonth(), 1), hasta: addDays(d, 1) }
    }
    return { desde: startOfDay(fromInputValue(customDesde)), hasta: addDays(startOfDay(fromInputValue(customHasta)), 1) }
  }, [rangoModo, hoy, customDesde, customHasta])

  const [todas, setFilas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    const { data, error: fetchError } = await fetchReporteMovimientos({
      desde: desde.toISOString(),
      hasta: hasta.toISOString(),
      seccionId: seccionId || null,
      ubicacionId: ubicacionId || null,
      tipo: tipo || null,
    })
    if (fetchError) setError(fetchError)
    else {
      setFilas(data || [])
      setError(null)
    }
    setLoading(false)
  }, [desde, hasta, seccionId, ubicacionId, tipo])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Lo demás lo filtra el servidor; la búsqueda, sobre lo que ya llegó.
  const filas = useMemo(() => todas.filter((f) => coincideNombre(q, f.prenda, formatTalla(f.talla), f.talla, f.seccion)), [todas, q])
  const totalEntradas = useMemo(() => filas.filter((f) => f.cantidad > 0).reduce((s, f) => s + f.cantidad, 0), [filas])
  const totalSalidas = useMemo(() => filas.filter((f) => f.cantidad < 0).reduce((s, f) => s + f.cantidad, 0), [filas])

  return (
    <div className="page">
      <div className="new-order-header">
        <h2 className="section-title">Movimientos de inventario <AyudaModulo id="inventario-movimientos" /></h2>
        <div className="acciones-titulo">
          <ExportarBoton
            compacto
            nombreArchivo="Movimientos de inventario"
            cargando={loading || loadingCatalogos}
            vacio={Boolean(error) || filas.length === 0}
            obtenerReporte={() => reporteMovimientosInventario(filas, {
              tipo: (t) => TIPO_LABEL[t] || t,
              filtros: [
                ['Búsqueda', q.trim()],
                ['Fechas', textoRango(toInputValue(desde), toInputValue(addDays(hasta, -1)))],
                ['Tipo', tipo && (TIPO_LABEL[tipo] || tipo)],
                ['Sección', secciones.find((x) => x.id === seccionId)?.nombre],
                ['Ubicación', ubicaciones.find((x) => x.id === ubicacionId)?.nombre],
                [avisoTope(todas), Boolean(avisoTope(todas))],
              ],
            })}
          />
          <Link to="/inventario" className="btn btn--ghost btn--small">
            ← Inventario
          </Link>
        </div>
      </div>
      <p className="page-subtitle">Entradas, salidas, ajustes y conteos de todas las secciones, en un rango de fechas.</p>

      <div className="order-filters">
        <div className="order-filters__group">
          <span className="order-filters__label">Rango</span>
          <div className="order-filters__chips">
            {[
              ['hoy', 'Hoy'],
              ['semana', 'Esta semana'],
              ['mes', 'Este mes'],
              ['custom', 'Personalizado'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={'chip' + (rangoModo === key ? ' chip--active' : '')}
                onClick={() => filtros.poner(key === 'custom' ? { rango: key } : { rango: key === 'hoy' ? '' : key, desde: '', hasta: '' })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar artículo, modelo o talla…"
        selects={[
          { nombre: 'tipo', etiqueta: 'Tipo', opciones: Object.entries(TIPO_LABEL).map(([valor, texto]) => ({ valor, texto })) },
          { nombre: 'seccion', etiqueta: 'Sección', todos: 'Todas', opciones: secciones.map((x) => ({ valor: x.id, texto: x.nombre })) },
          { nombre: 'almacen', etiqueta: 'Almacén', opciones: ubicaciones.map((x) => ({ valor: x.id, texto: x.nombre })) },
        ]}
        fechas={rangoModo === 'custom' ? { desde: 'desde', hasta: 'hasta' } : null}
        mostrando={filas.length}
        total={todas.length}
      />

      {!loading && !error && filas.length > 0 && (
        <p className="page-subtitle" style={{ marginTop: -8 }}>
          {filas.length} movimiento{filas.length === 1 ? '' : 's'} · entradas +{totalEntradas} · salidas {totalSalidas}
        </p>
      )}

      {!loading && avisoTope(todas) && <p className="form-error">{avisoTope(todas)}.</p>}
      {loading && <Loading label="Cargando movimientos…" />}
      {error && <ErrorState error={error} onRetry={cargar} />}
      {!loading && !error && filas.length === 0 && <EmptyState>{todas.length ? 'Ningún movimiento coincide con la búsqueda.' : 'No hay movimientos en este rango con estos filtros.'}</EmptyState>}
      {!loading && !error && filas.length > 0 && (
        <div className="revision__tabla-wrap">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Prenda</th>
                <th>Sección</th>
                <th>Ubicación</th>
                <th>Tipo</th>
                <th>Cantidad</th>
                <th>Motivo</th>
                <th>Nota</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td>{formatFecha(f.creado_en)}</td>
                  <td>
                    {f.prenda} · {formatTalla(f.talla)}
                  </td>
                  <td>{f.seccion}</td>
                  <td>{f.ubicacion}</td>
                  <td>{TIPO_LABEL[f.tipo] || f.tipo}</td>
                  <td style={{ color: f.cantidad < 0 ? 'var(--color-danger)' : 'var(--color-good)', fontWeight: 700 }}>
                    {f.cantidad > 0 ? `+${f.cantidad}` : f.cantidad}
                  </td>
                  <td>{f.motivo}</td>
                  <td>
                    {f.nota || '—'}
                    {f.traspaso_folio && ` (${f.traspaso_folio})`}
                  </td>
                  <td>{f.usuario || 'Sistema'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
