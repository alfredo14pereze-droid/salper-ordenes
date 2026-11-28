import { useEffect, useState } from 'react'
import Modal from '../talleros/Modal'
import PagosFilas from './PagosFilas'
import { useAuth } from '../../contexts/AuthContext'
import { canForceDelivery } from '../../utils/permissions'
import { fetchCobro, entregarConCobro } from '../../services/cobroService'
import { avisarCambioCobro } from '../../hooks/useCreditoOrden'
import { formatDate } from '../../utils/dates'
import {
  pesos, etiquetaMetodo, etiquetaTipoPago, filaVacia, estadoPagos, pagosParaEnviar,
  casoCobro, soloCredito, fechaEnDias, problemaAlConfirmar,
} from '../../utils/cobroEntrega'

// V226 — Modal de entrega y cobro. Se abre al tocar "Confirmar entrega al
// cliente" (detalle, tarjeta de la lista y Entrega masiva).
//   A · sin cobro (mostrador, Salper, ATR): confirmación simple.
//   B · con resto: Liquidar ahora (pagos, mixtos) o Entregar a crédito.
//   C · resto $0: "Pagado ✓" y Confirmar entrega.
// Si falta precio, solo crédito "de todos modos" con motivo (V160).
export default function EntregaCobroModal({ order, onClose, onEntregada }) {
  const { role } = useAuth()
  const puedeForzar = canForceDelivery(role)
  const [cobro, setCobro] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [modo, setModo] = useState(null) // 'liquidar' | 'credito'
  const [filas, setFilas] = useState([])
  const [conAbono, setConAbono] = useState(false)
  const [fecha, setFecha] = useState('')
  const [nota, setNota] = useState('')
  const [motivo, setMotivo] = useState('')

  useEffect(() => {
    let vivo = true
    fetchCobro(order.id).then(({ data, error: e }) => {
      if (!vivo) return
      setCargando(false)
      if (e) setError(e)
      else {
        setCobro(data)
        if (soloCredito(data)) setModo('credito')
      }
    })
    return () => { vivo = false }
  }, [order.id])

  const folio = order.order_number ? `#${order.order_number}` : ''
  const titulo = `Entregar orden ${folio}`.trim()
  const caso = casoCobro(cobro)
  const forzada = !!cobro?.bloqueo
  const pagosEnviar = modo === 'credito' && !conAbono ? [] : pagosParaEnviar(filas)
  const est = cobro ? estadoPagos(cobro.resto, pagosParaEnviar(filas)) : null
  const problema = cobro ? problemaAlConfirmar(cobro, modo, modo === 'credito' && !conAbono ? [] : filas) : null
  const faltaMotivo = forzada && motivo.trim().length < 5

  function elegir(m) {
    setModo(m)
    setError(null)
    if (m === 'liquidar') setFilas((f) => (f.length ? f : [filaVacia(cobro.resto > 0 ? cobro.resto.toFixed(2) : '')]))
    if (m === 'credito' && filas.length === 0) setFilas([filaVacia()])
  }

  // "Faltan $X — ¿registrar como abono y dejar el resto a crédito?"
  function pasarACredito() {
    setModo('credito')
    setConAbono(true)
    setError(null)
  }

  async function confirmar(condicion) {
    setGuardando(true)
    setError(null)
    const { error: e } = await entregarConCobro(order.id, {
      condicion,
      pagos: condicion === 'sin_cobro' ? [] : pagosEnviar,
      fechaLimite: condicion === 'credito' ? fecha : null,
      nota: condicion === 'credito' ? nota.trim() : null,
      forzar: forzada,
      motivo: forzada ? motivo.trim() : null,
    })
    setGuardando(false)
    if (e) {
      setError(e)
      return
    }
    avisarCambioCobro()
    onEntregada?.()
    onClose()
  }

  return (
    <Modal title={titulo} onClose={guardando ? () => {} : onClose}>
      <div className="entrega-cobro">
        {cargando && <p className="page-subtitle">Cargando cuenta…</p>}

        {!cargando && !cobro && error && <p className="form-error">{error.message}</p>}

        {cobro && forzada && (
          <div className="entrega-forzar">
            <p className="fin-missing" style={{ marginTop: 0 }}>{cobro.bloqueo}</p>
            {puedeForzar ? (
              <label className="entrega-forzar__motivo">
                Si de todos modos ya se entregó, escribe el motivo (queda registrado con tu nombre).
                {caso !== 'sin_cobro' && ' Se entrega a crédito: el total no está completo.'}
                <textarea
                  className="input"
                  rows={2}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej. El cliente se la llevó; el precio se captura después."
                />
              </label>
            ) : (
              <p className="page-subtitle">Captura lo que falta en el detalle de la orden y vuelve a intentarlo.</p>
            )}
          </div>
        )}

        {/* ---------- Caso A: sin cobro ---------- */}
        {cobro && caso === 'sin_cobro' && (
          <>
            <p className="entrega-cobro__simple">
              ¿Marcar como entregada? <span className="page-subtitle">({cobro.motivo_sin_cobro}: no lleva cobro.)</span>
            </p>
            <div className="entrega-cobro__acciones">
              <button
                type="button"
                className="btn btn--primary"
                disabled={guardando || (forzada && (!puedeForzar || faltaMotivo))}
                onClick={() => confirmar('sin_cobro')}
              >
                {guardando ? 'Guardando…' : 'Sí, marcar como entregada'}
              </button>
              <button type="button" className="btn btn--ghost" disabled={guardando} onClick={onClose}>Cancelar</button>
            </div>
          </>
        )}

        {/* ---------- Casos B y C ---------- */}
        {cobro && caso !== 'sin_cobro' && (
          <>
            {cobro.pedido && (
              <p className="entrega-cobro__pedido">
                Este pedido ({cobro.pedido.folio}) incluye {cobro.pedido.n_ordenes} {cobro.pedido.n_ordenes === 1 ? 'orden' : 'órdenes'}:{' '}
                {cobro.pedido.ordenes.map((o) => o.order_number).join(', ')}. La cuenta es del pedido completo.
              </p>
            )}
            {cobro.lineas_sin_surtida > 0 && (
              <p className="entrega-cobro__aviso">
                {cobro.lineas_sin_surtida === 1 ? 'Una talla no tiene' : `${cobro.lineas_sin_surtida} tallas no tienen`} cantidad surtida
                capturada en Terminado: se cobra la cantidad pedida.
              </p>
            )}
            {cobro.total_incompleto && !forzada && (
              <p className="entrega-cobro__aviso">
                Otra orden del pedido no tiene precio: el total está incompleto y solo se puede entregar a crédito.
              </p>
            )}

            <div className="table-scroll">
              <table className="entrega-cobro__tabla">
                <thead>
                  <tr><th>Prenda / talla</th><th>Cant. surtida</th><th>Precio unitario</th><th>Importe</th></tr>
                </thead>
                <tbody>
                  {cobro.renglones.map((r) => (
                    <tr key={`${r.item_index}-${r.size_index}`}>
                      <td>{r.prenda} {r.talla}</td>
                      <td className="num">
                        {r.cantidad_surtida == null ? <span title="Sin surtida: se usa la pedida">{r.cantidad} <small>(pedida)</small></span>
                          : Number(r.cantidad_surtida) !== Number(r.cantidad_pedida) ? <span>{r.cantidad_surtida} <small>de {r.cantidad_pedida}</small></span>
                            : r.cantidad_surtida}
                      </td>
                      <td className="num">
                        {r.venta_mostrador ? <small>Mostrador</small> : r.precio_unitario == null ? <span className="fin-missing-inline">Sin precio</span> : pesos(r.precio_unitario)}
                      </td>
                      <td className="num">{r.venta_mostrador || r.precio_unitario == null ? '—' : pesos(r.importe)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {cobro.pedido && (
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                Arriba, las prendas de esta orden. Total por orden:{' '}
                {cobro.pedido.ordenes.map((o) => `${o.order_number} ${pesos(o.total)}`).join(' · ')}
              </p>
            )}

            <dl className="entrega-cobro__resumen">
              {cobro.requiere_factura && Number(cobro.iva) > 0 && (
                <>
                  <dt>Subtotal</dt><dd>{pesos(cobro.subtotal)}</dd>
                  <dt>IVA</dt><dd>{pesos(cobro.iva)}</dd>
                </>
              )}
              <dt>Total{cobro.pedido ? ' del pedido' : ''}{soloCredito(cobro) ? ' (incompleto: falta precio)' : ''}</dt><dd>{pesos(cobro.total)}</dd>
              {cobro.pagos.length === 0 && (<><dt>Anticipo</dt><dd>{pesos(0)}</dd></>)}
              {cobro.pagos.map((p, i) => (
                <PagoRenglon key={p.id || `p${i}`} p={p} enPedido={!!cobro.pedido} />
              ))}
            </dl>
            {caso === 'pagada' ? (
              <p className="entrega-cobro__resto entrega-cobro__resto--ok">Pagado ✓</p>
            ) : (
              <p className="entrega-cobro__resto">Resto por cobrar: <b>{pesos(Math.max(cobro.resto, 0))}</b></p>
            )}
            {cobro.requiere_factura && (
              <p className="entrega-cobro__factura">Requiere factura a: <b>{cobro.razon_social || '(sin razón social)'}</b></p>
            )}

            {caso === 'pagada' && (
              <div className="entrega-cobro__acciones">
                <button type="button" className="btn btn--primary" disabled={guardando} onClick={() => confirmar('liquidado')}>
                  {guardando ? 'Guardando…' : 'Confirmar entrega'}
                </button>
                <button type="button" className="btn btn--ghost" disabled={guardando} onClick={onClose}>Cancelar</button>
              </div>
            )}

            {caso === 'cobrar' && (
              <>
                <div className="entrega-cobro__opciones">
                  <button
                    type="button"
                    className={`entrega-cobro__opcion${modo === 'liquidar' ? ' entrega-cobro__opcion--sel' : ''}`}
                    disabled={guardando || soloCredito(cobro)}
                    onClick={() => elegir('liquidar')}
                  >
                    <b>Liquidar ahora</b>
                    <span>El cliente paga el resto completo.</span>
                  </button>
                  <button
                    type="button"
                    className={`entrega-cobro__opcion${modo === 'credito' ? ' entrega-cobro__opcion--sel' : ''}`}
                    disabled={guardando}
                    onClick={() => elegir('credito')}
                  >
                    <b>Entregar a crédito</b>
                    <span>Paga después (puede dejar un abono).</span>
                  </button>
                </div>

                {modo === 'liquidar' && (
                  <div className="entrega-cobro__seccion">
                    <PagosFilas filas={filas} onChange={setFilas} disabled={guardando} />
                    {est.sobran > 0 && <p className="form-error">Los pagos suman {pesos(est.suma)}: sobran {pesos(est.sobran)}. Corrige los montos.</p>}
                    {est.faltan > 0 && est.suma > 0 && (
                      <div className="entrega-cobro__faltan">
                        <p>Faltan {pesos(est.faltan)} — ¿registrar como abono y dejar el resto a crédito?</p>
                        <button type="button" className="btn btn--ghost btn--small" disabled={guardando} onClick={pasarACredito}>
                          Sí, abono y resto a crédito
                        </button>
                      </div>
                    )}
                    {est.exacto && <p className="fin-ok">✓ Cubre el resto exacto.</p>}
                  </div>
                )}

                {modo === 'credito' && (
                  <div className="entrega-cobro__seccion">
                    <label className="pagos-filas__campo">
                      <span>Fecha límite de pago (opcional)</span>
                      <input className="input" type="date" value={fecha} disabled={guardando} min={fechaEnDias(0)} onChange={(e) => setFecha(e.target.value)} />
                    </label>
                    <div className="entrega-cobro__atajos">
                      {[15, 30, 60].map((d) => (
                        <button key={d} type="button" className={`chip${fecha === fechaEnDias(d) ? ' chip--active' : ''}`} disabled={guardando} onClick={() => setFecha(fechaEnDias(d))}>
                          {d} días
                        </button>
                      ))}
                      {fecha && <button type="button" className="chip" disabled={guardando} onClick={() => setFecha('')}>Sin fecha</button>}
                    </div>
                    <label className="pagos-filas__campo">
                      <span>Nota (opcional)</span>
                      <textarea className="input" rows={2} value={nota} disabled={guardando} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Paga cuando reciba la factura." />
                    </label>
                    <label className="fin-check">
                      <input type="checkbox" checked={conAbono} disabled={guardando} onChange={(e) => setConAbono(e.target.checked)} />
                      Registrar un abono ahora
                    </label>
                    {conAbono && (
                      <>
                        <PagosFilas filas={filas.length ? filas : [filaVacia()]} onChange={setFilas} disabled={guardando} />
                        {est.suma > 0 && !soloCredito(cobro) && est.faltan > 0 && (
                          <p className="entrega-cobro__queda">Queda a crédito: <b>{pesos(est.faltan)}</b></p>
                        )}
                      </>
                    )}
                  </div>
                )}

                {modo && (
                  <>
                    {problema && !(modo === 'liquidar' && est.suma > 0) && <p className="form-error">{problema}</p>}
                    <div className="entrega-cobro__acciones">
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={guardando || !!problema || (forzada && (!puedeForzar || faltaMotivo))}
                        onClick={() => confirmar(modo === 'liquidar' ? 'liquidado' : 'credito')}
                      >
                        {guardando ? 'Guardando…' : modo === 'liquidar' ? 'Cobrar y entregar' : forzada ? 'Entregar a crédito de todos modos' : 'Entregar a crédito'}
                      </button>
                      <button type="button" className="btn btn--ghost" disabled={guardando} onClick={onClose}>Cancelar</button>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}

        {cobro && error && <p className="form-error">{error.message}</p>}
      </div>
    </Modal>
  )
}

function PagoRenglon({ p, enPedido }) {
  const origen = p.origen === 'pedido' ? `${etiquetaTipoPago(p.tipo)} del pedido`
    : `${etiquetaTipoPago(p.tipo)}${enPedido && p.folio_orden ? ` (orden ${p.folio_orden})` : ''}`
  return (
    <>
      <dt>
        {origen}
        <small> · {formatDate(p.fecha)} · {etiquetaMetodo(p.metodo)}{p.referencia ? ` · ${p.referencia}` : ''}</small>
      </dt>
      <dd>−{pesos(p.monto)}</dd>
    </>
  )
}
