import BarraFiltros from '../components/common/BarraFiltros'
import { useFiltrosUrl } from '../hooks/useFiltrosUrl'
import { coincideFolio } from '../utils/buscarPorNombre'
import ExportarBoton from '../components/common/ExportarBoton'
import { reportePedidosColegio } from '../utils/reportesPantallas'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import RequireRole from '../components/common/RequireRole'
import { Loading, ErrorState, EmptyState } from '../components/common/States'
import { usePedidosColegio } from '../hooks/usePedidosColegio'
import { createColegio } from '../services/pedidosColegioService'
import { useAuth } from '../contexts/AuthContext'
import { canManagePedidosColegio, canViewPedidosColegio } from '../utils/permissions'
import { formatDate } from '../utils/dates'
import { formatMonto, calcSaldo } from '../utils/pedidosColegio'
import AyudaModulo from '../components/common/AyudaModulo'

// V57 — Pedidos Colegio (BETA, solo admin_general). Lista de colegios,
// cada uno expandible a sus pedidos, con el saldo pendiente de cada uno.
// V116 — consulta_tienda también entra, de solo lectura (ver
// canViewPedidosColegio); canManagePedidosColegio sigue gatekeeping cada
// botón de escritura dentro de PedidosColegioContent.
export default function PedidosColegioPage() {
  return (
    <RequireRole allow={canViewPedidosColegio}>
      <PedidosColegioContent />
    </RequireRole>
  )
}

function AddColegioForm({ onCreated }) {
  const [open, setOpen] = useState(false)
  const [nombre, setNombre] = useState('')
  const [codigo, setCodigo] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const { error: createError } = await createColegio(nombre, codigo)
    setSaving(false)
    if (createError) {
      setError(createError)
      return
    }
    setNombre('')
    setCodigo('')
    setOpen(false)
    onCreated()
  }

  if (!open) {
    return (
      <button type="button" className="btn btn--secondary btn--small" onClick={() => setOpen(true)}>
        + Agregar colegio
      </button>
    )
  }

  return (
    <form className="order-form card" onSubmit={handleSubmit}>
      <div className="form-row">
        <label>
          Nombre del colegio *
          <input type="text" className="input" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        </label>
        <label>
          Código de folio * (1 a 6 letras)
          <input
            type="text"
            className="input"
            value={codigo}
            maxLength={6}
            placeholder="Ej. IT"
            onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
        </label>
      </div>
      <p className="pantone-hint">El folio de cada pedido será este código + un consecutivo (ej. IT1, IT2…).</p>
      {error && <p className="form-error">{error.message}</p>}
      <div className="order-form__actions">
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)} disabled={saving}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary" disabled={saving || !nombre.trim() || !codigo}>
          {saving ? 'Guardando…' : 'Guardar colegio'}
        </button>
      </div>
    </form>
  )
}

function PedidosColegioContent() {
  const { role } = useAuth()
  const puedeGestionar = canManagePedidosColegio(role)
  const { colegios, pedidos, loading, error, refresh } = usePedidosColegio()
  const [expanded, setExpanded] = useState(() => new Set())

  const filtros = useFiltrosUrl(['q', 'colegio', 'pago'])
  const { q, colegio: fColegio, pago } = filtros.valores

  const visibles = useMemo(() => {
    const nombre = new Map(colegios.map((c) => [c.id, c.nombre]))
    return pedidos.filter((p) => (!fColegio || p.colegio_id === fColegio)
      && (!pago || (pago === 'saldo') === (calcSaldo(p, p.colegio_pedido_abonos) > 0))
      && coincideFolio(q, [p.folio], p.cliente_nombre, p.cliente_referencia, nombre.get(p.colegio_id)))
  }, [pedidos, colegios, q, fColegio, pago])
  // Con filtros solo salen los colegios con resultados, ya abiertos.
  const hayFiltros = filtros.hayActivos
  const pedidosByColegio = useMemo(() => {
    const map = new Map()
    for (const p of visibles) {
      if (!map.has(p.colegio_id)) map.set(p.colegio_id, [])
      map.get(p.colegio_id).push(p)
    }
    return map
  }, [visibles])
  const colegiosVisibles = hayFiltros ? colegios.filter((c) => pedidosByColegio.has(c.id)) : colegios

  function toggle(id) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (loading) return <Loading label="Cargando pedidos de colegio…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />

  return (
    <div className="page">
      <div className="section-header">
        <h2 className="section-title">
          Pedidos Colegio <span className="badge badge--outline">Beta</span>
          <AyudaModulo id="pedidos-colegio" />
        </h2>
        <div className="acciones-titulo">
          <ExportarBoton
            compacto
            nombreArchivo="Pedidos Colegio"
            vacio={visibles.length === 0}
            obtenerReporte={() => reportePedidosColegio(colegiosVisibles, (id) => pedidosByColegio.get(id) || [], [
              ['Búsqueda', q.trim()],
              ['Colegio', colegios.find((c) => c.id === fColegio)?.nombre],
              ['Pago', pago && (pago === 'saldo' ? 'Con saldo' : 'Liquidado')],
            ])}
          />
          {puedeGestionar && <AddColegioForm onCreated={refresh} />}
        </div>
      </div>
      <p className="page-subtitle">
        Cada pedido lleva folio por colegio y su recibo en PDF.{!puedeGestionar && ' Modo solo lectura.'}
      </p>

      <BarraFiltros
        filtros={filtros}
        placeholder="Buscar folio, alumno, padre o colegio…"
        selects={[
          { nombre: 'colegio', etiqueta: 'Colegio', opciones: colegios.map((c) => ({ valor: c.id, texto: c.nombre })) },
          { nombre: 'pago', etiqueta: 'Pago', opciones: [{ valor: 'saldo', texto: 'Con saldo' }, { valor: 'liquidado', texto: 'Liquidado' }] },
        ]}
        mostrando={visibles.length}
        total={pedidos.length}
      />
      {hayFiltros && colegiosVisibles.length === 0 && <EmptyState>Ningún pedido coincide con estos filtros.</EmptyState>}

      {colegios.length === 0 ? (
        <EmptyState>Todavía no hay colegios dados de alta.</EmptyState>
      ) : (
        <div className="document-list">
          {colegiosVisibles.map((colegio) => {
            const lista = pedidosByColegio.get(colegio.id) || []
            const saldoTotal = lista.reduce((sum, p) => sum + calcSaldo(p, p.colegio_pedido_abonos), 0)
            const isOpen = hayFiltros || expanded.has(colegio.id)
            return (
              <section key={colegio.id} className="card">
                <div className="section-header" style={{ marginBottom: isOpen ? 12 : 0 }}>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    style={{ textAlign: 'left', flex: 1, justifyContent: 'flex-start' }}
                    onClick={() => toggle(colegio.id)}
                    aria-expanded={isOpen}
                  >
                    {isOpen ? '▾' : '▸'} <strong>{colegio.nombre}</strong>{' '}
                    <span className="badge badge--outline">{colegio.codigo_folio}</span>{' '}
                    <span className="section-count">
                      {lista.length} pedido{lista.length === 1 ? '' : 's'}
                      {saldoTotal > 0 ? ` · ${formatMonto(saldoTotal)} por cobrar` : ''}
                    </span>
                  </button>
                  {puedeGestionar && (
                    <Link to={`/pedidos-colegio/nuevo?colegio=${colegio.id}`} className="btn btn--primary btn--small">
                      + Nuevo pedido
                    </Link>
                  )}
                </div>

                {isOpen &&
                  (lista.length === 0 ? (
                    <p className="pantone-hint">Este colegio todavía no tiene pedidos.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="simple-table">
                        <thead>
                          <tr>
                            <th>Folio</th>
                            <th>Cliente</th>
                            <th>Fecha</th>
                            <th style={{ textAlign: 'right' }}>Subtotal</th>
                            <th style={{ textAlign: 'right' }}>Saldo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lista.map((p) => {
                            const saldo = calcSaldo(p, p.colegio_pedido_abonos)
                            return (
                              <tr key={p.id}>
                                <td>
                                  <Link to={`/pedidos-colegio/${p.id}`} style={{ color: 'var(--color-text)' }}>
                                    <strong>{p.folio}</strong>
                                  </Link>
                                </td>
                                <td>
                                  {p.cliente_nombre}
                                  {p.cliente_referencia ? ` · ${p.cliente_referencia}` : ''}
                                </td>
                                <td>{formatDate(p.fecha_pedido)}</td>
                                <td style={{ textAlign: 'right' }}>{formatMonto(p.subtotal)}</td>
                                <td
                                  style={{
                                    textAlign: 'right',
                                    fontWeight: 700,
                                    color: saldo > 0 ? 'var(--color-danger)' : 'var(--color-good)',
                                  }}
                                >
                                  {formatMonto(saldo)}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
