import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import PagosFilas from './PagosFilas'
import { fetchCobro, registrarAbonoCobro } from '../../services/cobroService'
import { avisarCambioCobro } from '../../hooks/useCreditoOrden'
import { formatDate } from '../../utils/dates'
import {
  pesos, etiquetaMetodo, etiquetaTipoPago, filaVacia, estadoPagos, pagosParaEnviar, soloCredito, fechaEnDias,
} from '../../utils/cobroEntrega'

// V227 — "Cobro de la entrega" en el detalle de una orden entregada con el
// modal de cobro (V226): cómo se entregó, saldo, historial de pagos (anticipo,
// abonos, liquidación) y "Registrar abono" si quedó a crédito. Las órdenes
// entregadas antes de V226 no tienen este registro y la tarjeta no sale.
const ROLES_ABONO = ['ventas', 'contabilidad', 'admin_tienda', 'admin_general'] // mismos que anticipos

export default function OrderCobroCard({ order, onUpdated }) {
  const { role } = useAuth()
  const [cobro, setCobro] = useState(null)
  const [abriendo, setAbriendo] = useState(false)
  const [filas, setFilas] = useState([filaVacia()])
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const [aviso, setAviso] = useState(null)

  const cargar = useCallback(async () => {
    const { data } = await fetchCobro(order.id)
    setCobro(data || null)
  }, [order.id])

  useEffect(() => { cargar() }, [cargar, order.status])

  const e = cobro?.entrega
  if (!cobro || !e) return null

  const credito = e.condicion_entrega === 'credito'
  const saldo = Math.max(Number(cobro.resto) || 0, 0)
  const vencida = credito && e.credito_fecha_limite && e.credito_fecha_limite < fechaEnDias(0)
  const puedeAbonar = credito && ROLES_ABONO.includes(role) && !order.eliminada_en
  const enviar = pagosParaEnviar(filas)
  const est = estadoPagos(saldo, enviar)
  const topeSaldo = !soloCredito(cobro)
  const problema = enviar.length === 0 ? 'Agrega el monto del abono.'
    : est.invalidas > 0 ? 'Cada pago necesita método y un monto mayor a cero.'
      : topeSaldo && est.sobran > 0 ? `El abono es mayor que el saldo (sobran ${pesos(est.sobran)}).` : null

  async function guardar() {
    setGuardando(true)
    setError(null)
    const { data, error: err } = await registrarAbonoCobro(order.id, enviar, nota.trim())
    setGuardando(false)
    if (err) {
      setError(err)
      return
    }
    setCobro(data)
    setAbriendo(false)
    setFilas([filaVacia()])
    setNota('')
    setAviso(data?.entrega?.condicion_entrega === 'liquidado' ? '✓ Abono registrado. El crédito quedó liquidado.' : `✓ Abono registrado. Saldo: ${pesos(data?.resto)}`)
    avisarCambioCobro()
    onUpdated?.()
  }

  return (
    <div className="cobro-card">
      <h3 className="section-title section-title--small">Cobro de la entrega</h3>

      <p className="cobro-card__estado">
        {e.condicion_entrega === 'sin_cobro' && <span className="badge badge--mostrador">Entregada sin cobro</span>}
        {e.condicion_entrega === 'liquidado' && <span className="badge badge--liquidado">Liquidada ✓</span>}
        {credito && (
          <span className={`badge badge--credito${vencida ? ' badge--credito-vencido' : ''}`}>
            Crédito · {pesos(saldo)} pendiente{vencida ? ' (vencido)' : ''}
          </span>
        )}
        <span className="page-subtitle">
          {' '}Entregó {e.entregado_por_nombre || '—'} el {formatDate(e.entregado_en)}
          {e.liquidado_en && e.condicion_entrega === 'liquidado' && e.resto_al_entregar > 0 ? ` · liquidada el ${formatDate(e.liquidado_en)}` : ''}
        </span>
      </p>
      {credito && (e.credito_fecha_limite || e.credito_nota) && (
        <p className="cobro-card__credito">
          {e.credito_fecha_limite && <>Paga a más tardar el <b className={vencida ? 'cobro-card__vencida' : ''}>{formatDate(e.credito_fecha_limite)}</b>. </>}
          {e.credito_nota}
        </p>
      )}
      {cobro.pedido && (
        <p className="page-subtitle" style={{ margin: 0 }}>La cuenta es del pedido {cobro.pedido.folio} ({cobro.pedido.n_ordenes} órdenes).</p>
      )}

      {e.condicion_entrega !== 'sin_cobro' && (
        <>
          <dl className="entrega-cobro__resumen">
            <dt>Total{cobro.pedido ? ' del pedido' : ''}{soloCredito(cobro) ? ' (incompleto: falta precio)' : ''}</dt><dd>{pesos(cobro.total)}</dd>
            {cobro.pagos.map((p, i) => (
              <PagoFila key={p.id || `p${i}`} p={p} enPedido={!!cobro.pedido} />
            ))}
            <dt><b>Saldo</b></dt><dd><b>{pesos(saldo)}</b></dd>
          </dl>
        </>
      )}

      {aviso && <p className="fin-ok">{aviso}</p>}

      {puedeAbonar && !abriendo && (
        <button type="button" className="btn btn--primary" onClick={() => { setAbriendo(true); setAviso(null) }}>
          Registrar abono
        </button>
      )}
      {puedeAbonar && abriendo && (
        <div className="entrega-cobro__seccion">
          <PagosFilas filas={filas} onChange={setFilas} disabled={guardando} />
          <label className="pagos-filas__campo">
            <span>Nota (opcional)</span>
            <input className="input" value={nota} disabled={guardando} onChange={(ev) => setNota(ev.target.value)} />
          </label>
          {enviar.length > 0 && !problema && topeSaldo && (
            <p className="entrega-cobro__queda">{est.faltan > 0 ? `Después del abono quedan ${pesos(est.faltan)}.` : 'Con este abono queda liquidada.'}</p>
          )}
          {problema && enviar.length > 0 && <p className="form-error">{problema}</p>}
          {error && <p className="form-error">{error.message}</p>}
          <div className="entrega-cobro__acciones">
            <button type="button" className="btn btn--primary" disabled={guardando || !!problema} onClick={guardar}>
              {guardando ? 'Guardando…' : 'Guardar abono'}
            </button>
            <button type="button" className="btn btn--ghost" disabled={guardando} onClick={() => { setAbriendo(false); setError(null) }}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function PagoFila({ p, enPedido }) {
  const origen = p.origen === 'pedido' ? `${etiquetaTipoPago(p.tipo)} del pedido`
    : `${etiquetaTipoPago(p.tipo)}${enPedido && p.folio_orden ? ` (orden ${p.folio_orden})` : ''}`
  return (
    <>
      <dt>
        {origen}
        <small> · {formatDate(p.fecha)} · {etiquetaMetodo(p.metodo)}{p.referencia ? ` · ${p.referencia}` : ''}{p.recibido_por ? ` · ${p.recibido_por}` : ''}</small>
      </dt>
      <dd>−{pesos(p.monto)}</dd>
    </>
  )
}
