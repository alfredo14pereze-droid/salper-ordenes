import { useNavigate } from 'react-router-dom'
import StatusBadge from './StatusBadge'
import TypeBadge from './TypeBadge'
import { formatDate, daysUntil } from '../../utils/dates'
import { isCompleted } from '../../utils/status'
import { resumenPrendas, resumenCantidades } from '../../utils/prendas'
import { useAuth } from '../../contexts/AuthContext'
import { canConfirmOrderChanges } from '../../utils/permissions'
import { codigoProductoFrisa, etiquetaSecuencia, secuenciaDeOrden } from '../../utils/frisa'
import { useLineasMostrador } from '../../hooks/useLineasMostrador'
import { useFolioPedido } from '../../hooks/useFolioPedido'
import { useCreditoOrden } from '../../hooks/useCreditoOrden'
import { pesos } from '../../utils/cobroEntrega'
import EntregaRapida from './EntregaRapida'

export default function OrderCard({ order, orderType, onUpdated }) {
  const navigate = useNavigate()
  const { role } = useAuth()
  const { user } = useAuth()
  // V128 — indicador de nota interna: mismo estilo que el azul de "modificada
  // después de confirmarse", pero en morado, para saber de un vistazo cuáles
  // órdenes tienen una nota que revisar (antes había que abrirlas una por una).
  // Las notas solo se muestran con sesión (nunca a invitados).
  // V130: una nota resuelta ya no se marca.
  const nota = user && !order.nota_resuelta_en ? order.notas_internas?.trim() : ''
  const days = daysUntil(order.requested_delivery_date)
  const completed = isCompleted(order.status)
  const prendas = resumenPrendas(order)
  // V231 — cantidades totales (sin desglose por talla).
  const cantidades = resumenCantidades(order)
  // V159 — si alguna línea es "venta de mostrador", etiqueta en la tarjeta.
  const lineasMostrador = useLineasMostrador(order.id)
  const conMostrador = !!lineasMostrador && lineasMostrador.size > 0
  // V176 — folio del pedido al que pertenece (solo lo ven los roles de dinero).
  const folioPedido = useFolioPedido(order.pedido_id)
  // V227 — entregada a crédito con saldo: "Crédito · $X pendiente" (rojo si venció).
  const credito = useCreditoOrden(order.id, order.status === 'completado')
  const badgeCredito = credito && (
    <span className={`badge badge--credito${credito.vencida ? ' badge--credito-vencido' : ''}`} title={credito.credito_fecha_limite ? `Fecha límite: ${formatDate(credito.credito_fecha_limite)}` : undefined}>
      Crédito · {pesos(credito.saldo)} pendiente{credito.vencida ? ' (vencido)' : ''}
    </span>
  )
  // V155 — órdenes de Frisa: código del producto y su secuencia de procesos.
  const codigoFrisa = codigoProductoFrisa(order)
  const secuenciaFrisa = etiquetaSecuencia(secuenciaDeOrden(order))
  // V38: una orden ya confirmada que se editó después queda marcada con
  // pending_reconfirmation_at — solo fábrica ve el cuadro completo en
  // azul (pedido explícito del usuario: "a los usuarios de la fábrica
  // les salga en color azul todo el cuadro"). Gana sobre la urgencia de
  // fecha (rojo/ámbar) porque es una señal más importante ahora mismo;
  // no aplica a canceladas/completadas (ver update_order_details).
  const needsReconfirm = !!order.pending_reconfirmation_at && !order.cancelled_at && !completed && canConfirmOrderChanges(role)

  let cardClass = 'order-card'
  let dueClass = 'order-card__due'
  let dueLabel = `Entrega en ${days} días`

  // Urgencia de fecha de entrega, en 3 escalones (nunca decorativo, solo
  // estado): vencida o ≤3 días → rojo (misma clase --overdue, ya sea que ya
  // haya pasado o esté a punto); 4-7 días → ámbar (--warning); más de 7,
  // neutro. "Completado"/"cancelada" van antes y ganan siempre.
  if (order.cancelled_at) {
    cardClass += ' order-card--cancelled'
  } else if (completed) {
    // Ya se completó: no tiene caso alarmar con "atrasada" — es un
    // indicador de "bien" (verde), no de urgencia.
    cardClass += ' order-card--good'
    dueClass += ' order-card__due--good'
    dueLabel = '✓ Entregada'
  } else if (days < 0) {
    cardClass += ' order-card--overdue'
    dueClass += ' order-card__due--overdue'
    dueLabel = `Atrasada ${Math.abs(days)} día${Math.abs(days) === 1 ? '' : 's'}`
  } else if (days === 0) {
    cardClass += ' order-card--overdue'
    dueClass += ' order-card__due--overdue'
    dueLabel = 'Entrega hoy'
  } else if (days <= 3) {
    cardClass += ' order-card--overdue'
    dueClass += ' order-card__due--overdue'
  } else if (days <= 7) {
    cardClass += ' order-card--warning'
    dueClass += ' order-card__due--warning'
  }

  // Gana sobre cualquier color de urgencia calculado arriba (pero no
  // sobre cancelada/completada, ya excluidas de needsReconfirm) — el
  // texto de la fecha de entrega se queda como estaba, solo cambia el
  // cuadro.
  if (needsReconfirm) {
    cardClass = 'order-card order-card--needs-reconfirm'
  } else if (nota && !order.cancelled_at && !completed) {
    // La señal azul de "modificada" es más urgente y gana si coinciden.
    cardClass = 'order-card order-card--con-nota'
  }

  return (
    <article className={cardClass} onClick={() => navigate(`/orden/${order.id}`)} role="button" tabIndex={0}>
      {/* Vista completa — de siempre. En celular, dentro del rediseño
          (.design-root), se oculta y se usa .order-card__compact en su
          lugar (ver dashboard-redesign.css); en cualquier otro contexto
          esto es lo único que se muestra, sin cambio. */}
      <div className="order-card__full">
        <div className="order-card__top">
          <span className="order-card__number">#{order.order_number}</span>
          {order.cancelled_at ? <span className="badge badge--danger">Cancelada</span> : <StatusBadge status={order.status} />}
        </div>
        <h3 className="order-card__client">{order.client_name}</h3>
        {order.equipo && <p className="order-card__prendas">Equipo: <b>{order.equipo}</b></p>}
        {order.numero_corte && <p className="order-card__prendas">Corte: <b>{order.numero_corte}</b></p>}
        {codigoFrisa && <p className="order-card__prendas">Producto: <b>{codigoFrisa}</b></p>}
        {codigoFrisa && order.folio_externo && <p className="order-card__prendas">Folio externo: <b>{order.folio_externo}</b></p>}
        {secuenciaFrisa && <p className="order-card__prendas">{secuenciaFrisa}</p>}
        {prendas && <p className="order-card__prendas">{prendas}</p>}
        <CantidadesOrden cantidades={cantidades} />
        {needsReconfirm && <p className="order-card__reconfirm-notice">✎ Se modificó después de confirmarse</p>}
        {nota && <p className="order-card__nota-notice">✎ Nota: {nota}</p>}
        <div className="order-card__meta">
          <TypeBadge type={orderType} />
          {conMostrador && <span className="badge badge--mostrador">Mostrador</span>}
          {folioPedido && <span className="badge badge--pedido">Pedido {folioPedido}</span>}
          {badgeCredito}
          <span className={dueClass}>{dueLabel}</span>
        </div>
        <div className="order-card__footer">
          <span>Entrega: {formatDate(order.requested_delivery_date)}</span>
          <span> · Creada: {formatDate(order.created_at)}</span>
          {order.created_by_nombre && <span> · Creada por: {order.created_by_nombre}</span>}
        </div>
      </div>

      {/* V117 — fila compacta tipo "rectángulo" para celular (rediseño,
          pedido explícito del usuario): oculta salvo en .design-root +
          celular. Folio + cliente · urgencia a la izquierda, chip de
          estado a la derecha — mismos datos que arriba, nada nuevo. */}
      <div className="order-card__compact">
        <div className="order-card__compact-text">
          <span className="order-card__number">
            #{order.order_number}
            {nota && <span className="order-card__nota-chip">✎ Nota</span>}
            {conMostrador && <span className="badge badge--mostrador" style={{ marginLeft: 6 }}>Mostrador</span>}
            {folioPedido && <span className="badge badge--pedido" style={{ marginLeft: 6 }}>{folioPedido}</span>}
          </span>
          {badgeCredito}
          <span className="order-card__compact-sub">
            {order.client_name} · {dueLabel}
          </span>
          {order.equipo && <span className="order-card__compact-prendas">Equipo: {order.equipo}</span>}
          {order.numero_corte && <span className="order-card__compact-prendas">Corte: {order.numero_corte}</span>}
          {codigoFrisa && <span className="order-card__compact-prendas">{codigoFrisa} · {secuenciaFrisa}</span>}
          {codigoFrisa && order.folio_externo && <span className="order-card__compact-prendas">Folio externo: {order.folio_externo}</span>}
          {prendas && <span className="order-card__compact-prendas">{prendas}</span>}
          <CantidadesOrden cantidades={cantidades} compacta />
        </div>
        {order.cancelled_at ? <span className="badge badge--danger">Cancelada</span> : <StatusBadge status={order.status} />}
      </div>

      {/* Lista para entregar: confirmar la entrega sin abrir la orden. */}
      <EntregaRapida order={order} onEntregada={onUpdated} variante="tarjeta" />
    </article>
  )
}

// V232 — cantidades de la tarjeta: un renglón por prenda con el nombre a la
// izquierda (se corta con "…" si es largo) y el número a la derecha, que
// nunca se corta. Con varias prendas, un renglón final de Total.
function CantidadesOrden({ cantidades, compacta = false }) {
  if (!cantidades) return null
  const { total, porPrenda } = cantidades
  const varias = porPrenda.length > 1
  return (
    <div className={`order-card__cantidades${compacta ? ' order-card__cantidades--compacta' : ''}`}>
      {varias &&
        porPrenda.map((p) => (
          <div key={p.nombre} className="order-card__cantidad">
            <span className="order-card__cantidad-nombre">{p.nombre}</span>
            <span className="order-card__cantidad-num">{p.piezas}</span>
          </div>
        ))}
      <div className="order-card__cantidad order-card__cantidad--total">
        <span className="order-card__cantidad-nombre">Total</span>
        <span className="order-card__cantidad-num">{total} pzas</span>
      </div>
    </div>
  )
}
