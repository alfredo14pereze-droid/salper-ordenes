import { useState } from 'react'
import { useParams, useLocation, Link } from 'react-router-dom'
import { useOrder } from '../hooks/useOrder'
import { useOrderTypes } from '../hooks/useOrderTypes'
import StatusStepper from '../components/orders/StatusStepper'
import StatusChanger, { tieneAccionesDeEstado } from '../components/orders/StatusChanger'
import EntregaRapida from '../components/orders/EntregaRapida'
import EntregaForzadaAviso from '../components/orders/EntregaForzadaAviso'
import StatusHistoryList from '../components/orders/StatusHistoryList'
import TypeBadge from '../components/orders/TypeBadge'
import PhotoGallery from '../components/orders/PhotoGallery'
import OrderItemsCard from '../components/orders/OrderItemsCard'
import OrderDocumentsCard from '../components/orders/OrderDocumentsCard'
import OrderPaymentsCard from '../components/orders/OrderPaymentsCard'
import OrderCobroCard from '../components/orders/OrderCobroCard'
import OrderFacturacionCard from '../components/orders/OrderFacturacionCard'
import PedidoDeOrdenCard from '../components/pedidos/PedidoDeOrdenCard'
import OrderDetailsCard from '../components/orders/OrderDetailsCard'
import OrderNotesCard from '../components/orders/OrderNotesCard'
import OrderReconfirmBanner from '../components/orders/OrderReconfirmBanner'
import OrderCambiosHistorial from '../components/orders/OrderCambiosHistorial'
import { useOrdenCambios } from '../hooks/useOrdenCambios'
import AvisoTallasDanadas from '../components/orders/AvisoTallasDanadas'
import EstimatedDaysCard from '../components/orders/EstimatedDaysCard'
import CancelOrderCard from '../components/orders/CancelOrderCard'
import OrderEtapasCard from '../components/orders/OrderEtapasCard'
import OrderBordadosCard from '../components/orders/OrderBordadosCard'
import OrderDisenosCard from '../components/orders/OrderDisenosCard'
import { DisenoAutorizadoCard } from '../components/orders/DisenoAutorizado'
import OrderSurtidoCard from '../components/orders/OrderSurtidoCard'
import AtrEtiquetaOrden from '../components/atr/AtrEtiquetaOrden'
import { FolioExternoFrisaCard } from '../components/frisa/FolioExternoFrisa'
import PdfPreviewModal from '../components/pdf/PdfPreviewModal'
import { Loading, ErrorState } from '../components/common/States'
import {
  buildOrderConfirmationPdfBlob,
  fetchPagosParaPdf,
  buildRemisionPdfBlob,
  orderConfirmationPdfFileName,
  remisionPdfFileName,
} from '../utils/generateOrderPdf'
import { useAuth } from '../contexts/AuthContext'
import {
  canViewRemision,
  canViewSurtido,
  canDeliverOrder,
  canSetEstimatedDays,
  canViewEtapas,
  canViewFinanzas,
  canGestionarInventarioTela,
  canCancelOrder,
  canDeleteOrder,
} from '../utils/permissions'
import { esRolDeEstacion } from '../config/vistasPorRol'
import EstacionOrderPage from './EstacionOrderPage'
import OrderCorteResumen from '../components/orders/OrderCorteResumen'
import AyudaModulo from '../components/common/AyudaModulo'
import SeccionDesplegable from '../components/common/SeccionDesplegable'
import { useDesplegables } from '../hooks/useDesplegables'
import MenuPdf from '../components/orders/MenuPdf'
import { formatDate } from '../utils/dates'

// 2026-12-11 — secciones plegables del detalle (las que no aplican al rol o a
// la orden no se pintan).
const SECCIONES_ORDEN = [
  { id: 'detalles', titulo: 'Detalles' },
  { id: 'dinero', titulo: 'Dinero y documentos' },
  { id: 'produccion', titulo: 'Producción' },
  { id: 'notas', titulo: 'Notas internas' },
  { id: 'historial', titulo: 'Historial' },
  { id: 'admin', titulo: 'Zona de administrador' },
]

// V96 — mismo criterio que DashboardPage.jsx: los roles de etapa ven una
// vista de estación mucho más chica, en la misma ruta /orden/:id. El
// branch vive en este wrapper para no romper las reglas de hooks (cada
// rama es un componente distinto con su propio set de hooks).
export default function OrderDetailPage() {
  const { role } = useAuth()
  if (esRolDeEstacion(role)) return <EstacionOrderPage />
  return <OrderDetailContent />
}

function OrderDetailContent() {
  const { user, role } = useAuth()
  const { id } = useParams()
  const location = useLocation()
  const { order, history, loading, error, refresh } = useOrder(id)
  const { orderTypes, typesByKey } = useOrderTypes()
  const { cambios } = useOrdenCambios(order)
  const [generatingPdf, setGeneratingPdf] = useState(null) // null | 'interno' | 'cliente' | 'remision'
  const [pdfError, setPdfError] = useState(null)
  // Si venimos de crear la orden (NewOrderPage.jsx), el PDF de confirmación
  // ya se generó allá y viaja en location.state — se abre en vista previa
  // aquí en vez de descargarse solo, igual que cualquier otro PDF del
  // sistema. Lazy init: solo se lee una vez al montar, así que cerrarlo
  // (setPreview(null)) no lo vuelve a abrir aunque location.state persista.
  const [preview, setPreview] = useState(() => location.state?.pdfPreview || null) // { blob, fileName } | null
  const secciones = useDesplegables('orden', SECCIONES_ORDEN, { abrirPrimera: false })

  if (loading) return <Loading label="Cargando orden…" />
  if (error) return <ErrorState error={error} onRetry={refresh} />
  if (!order) return <ErrorState error={new Error('Esta orden no existe.')} />

  // Vista previa antes de descargar (V26, Parte 4) — aplica tanto a la
  // confirmación de orden como a la remisión: se genera el blob y se abre
  // PdfPreviewModal; la descarga real solo pasa si el usuario le da al
  // botón de adentro del modal.
  async function handlePreviewPdf(variant) {
    setGeneratingPdf(variant)
    setPdfError(null)
    try {
      // Total y anticipo: solo si quien lo genera puede ver dinero.
      const pagos = user && canViewFinanzas(role) ? await fetchPagosParaPdf(order) : null
      const blob = await buildOrderConfirmationPdfBlob(order, {
        orderTypeLabel: typesByKey[order.order_type_key]?.label,
        variant,
        history,
        pagos,
      })
      setPreview({ blob, fileName: orderConfirmationPdfFileName(order, variant) })
    } catch (err) {
      setPdfError(err)
    } finally {
      setGeneratingPdf(null)
    }
  }

  async function handlePreviewRemision() {
    setGeneratingPdf('remision')
    setPdfError(null)
    try {
      const blob = await buildRemisionPdfBlob(order, { orderTypeLabel: typesByKey[order.order_type_key]?.label })
      setPreview({ blob, fileName: remisionPdfFileName(order) })
    } catch (err) {
      setPdfError(err)
    } finally {
      setGeneratingPdf(null)
    }
  }

  // 2026-12-11 — pantalla más limpia: a la vista el avance, la acción del
  // momento, Prendas y Fotos; lo demás en secciones que se abren tocándolas
  // (todas arrancan cerradas y se recuerda cuáles dejaste abiertas).
  const opcionesPdf = [
    { key: 'interno', label: 'PDF interno', onClick: () => handlePreviewPdf('interno') },
    { key: 'cliente', label: 'PDF para cliente', onClick: () => handlePreviewPdf('cliente') },
    ...(order.status === 'completado' && canViewRemision(role)
      ? [{ key: 'remision', label: 'Remisión', onClick: handlePreviewRemision }]
      : []),
  ]
  const esFrisa = order.order_type_key === 'frisa'
  const verFinanzas = !!user && canViewFinanzas(role)
  const llevaBordado = order.items?.some((it) => it.lleva_bordado)
  const verSurtido = order.items?.length > 0 && canViewSurtido(role)
  const verEtapas = !!user && !order.eliminada_en && canViewEtapas(role)
  const verCorte = !!user && canGestionarInventarioTela(role)
  // Diseños y "Diseño autorizado" solo pintan algo en sublimación (o si
  // admin de fábrica sube diseños: ese rol ya ve Etapas).
  const verDisenos = !!user && order.order_type_key === 'sublimacion'
  const hayProduccion = verEtapas || verCorte || llevaBordado || verSurtido || verDisenos
  const verAdmin = (canCancelOrder(role) || canDeleteOrder(role)) && !order.eliminada_en
  const notaPendiente = !!order.notas_internas && !order.nota_resuelta_en
  const errorAlCrear = [
    location.state?.photoUploadError && `hubo un problema subiendo las fotos: ${location.state.photoUploadError}. Puedes intentarlo de nuevo en "Fotos".`,
    location.state?.documentError && `hubo un problema subiendo un documento: ${location.state.documentError}. Reintenta en "Dinero y documentos".`,
    location.state?.anticipoError && `hubo un problema guardando el anticipo: ${location.state.anticipoError}. Regístralo de nuevo en "Dinero y documentos".`,
    location.state?.pedidoError && location.state.pedidoError,
    location.state?.folioExternoError && `no se guardó el folio externo: ${location.state.folioExternoError}. Captúralo en "Detalles".`,
    location.state?.equipoError && `no se guardó el equipo: ${location.state.equipoError}. Captúralo en "Detalles" → Editar.`,
  ].filter(Boolean)

  return (
    <div className="page page--narrow">
      <div>
        <Link to="/" className="back-link">
          ← Volver al dashboard
        </Link>
        <div className="order-detail__header">
          <div>
            <h2 className="order-detail__number">
              Orden #{order.order_number} <AyudaModulo id="detalle-orden" />
            </h2>
            <p className="order-detail__client">{order.client_name}</p>
            <p className="orden-encabezado__chips">
              {order.eliminada_en && <span className="badge badge--danger">Eliminada</span>}
              {order.cancelled_at && <span className="badge badge--danger">Cancelada</span>}
              <TypeBadge type={typesByKey[order.order_type_key]} />
              {order.requested_delivery_date && (
                <span className="badge badge--outline">Entrega: {formatDate(order.requested_delivery_date)}</span>
              )}
            </p>
          </div>
          <MenuPdf opciones={opcionesPdf} generando={generatingPdf} />
        </div>
      </div>
      {pdfError && <p className="form-error">No se pudo generar el PDF: {pdfError.message}</p>}
      {errorAlCrear.map((texto) => (
        <p key={texto} className="form-error">
          {texto.startsWith('La orden') ? texto : `La orden se creó, pero ${texto}`}
        </p>
      ))}
      {order.eliminada_en && (
        <p className="form-error">Esta orden fue eliminada — ya no admite cambios de ningún rol.</p>
      )}
      {preview && <PdfPreviewModal blob={preview.blob} fileName={preview.fileName} onClose={() => setPreview(null)} />}

      <AvisoTallasDanadas order={order} />
      <OrderReconfirmBanner order={order} cambios={cambios} tiposPorClave={typesByKey} onUpdated={refresh} />

      <StatusStepper status={order.status} />

      <div className="orden-limpia">
        {/* Lista para entregar: botón grande arriba para confirmar la entrega. */}
        <EntregaRapida order={order} onEntregada={refresh} />

        {/* V160 — registro de una entrega forzada (falta de precio/factura). */}
        {user && (canViewFinanzas(role) || canDeliverOrder(role)) && <EntregaForzadaAviso order={order} />}

        {/* V49 — solo si el rol tiene algo que hacer aquí (evita la tarjeta vacía). */}
        {user && !order.eliminada_en && (tieneAccionesDeEstado(role, order) || canSetEstimatedDays(role, order)) && (
          <section className="card">
            <StatusChanger order={order} onUpdated={refresh} />
            <EstimatedDaysCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V211 — orden de ATR: ¿ya se sumó al inventario? (con "Subir a bodega"). */}
        {user && <AtrEtiquetaOrden order={order} />}

        <section className="card card--placeholders">
          <OrderItemsCard order={order} onUpdated={refresh} />
        </section>

        <section className="card">
          <PhotoGallery order={order} onUpdated={refresh} />
        </section>

        <SeccionDesplegable control={secciones} id="detalles" titulo="Detalles">
          {() => (
            <div className="orden-limpia__sub">
              <OrderDetailsCard order={order} orderTypes={orderTypes} onUpdated={refresh} sinTitulo />
              {/* V218 — folio externo de la orden de taller de Frisa. */}
              {esFrisa && <FolioExternoFrisaCard order={order} onUpdated={refresh} />}
            </div>
          )}
        </SeccionDesplegable>

        {user && (
          <SeccionDesplegable control={secciones} id="dinero" titulo={verFinanzas ? 'Dinero y documentos' : 'Documentos'}>
            {() => (
              <div className="orden-limpia__sub">
                {/* V227 — cómo se cobró la entrega, saldo de crédito y "Registrar abono". */}
                {verFinanzas && order.status === 'completado' && !esFrisa && (
                  <section className="card"><OrderCobroCard order={order} onUpdated={refresh} /></section>
                )}
                {/* V155 — las órdenes de Frisa no llevan precio ni anticipos. */}
                {verFinanzas && !esFrisa && (
                  <section className="card"><OrderPaymentsCard order={order} onUpdated={refresh} /></section>
                )}
                {/* V176 — a qué pedido pertenece la orden (o agregarla a uno). */}
                {verFinanzas && !esFrisa && (
                  <section className="card"><PedidoDeOrdenCard order={order} onUpdated={refresh} /></section>
                )}
                {verFinanzas && (
                  <section className="card"><OrderFacturacionCard order={order} onUpdated={refresh} /></section>
                )}
                <section className="card"><OrderDocumentsCard order={order} onUpdated={refresh} /></section>
              </div>
            )}
          </SeccionDesplegable>
        )}

        {hayProduccion && (
          <SeccionDesplegable control={secciones} id="produccion" titulo="Producción">
            {() => (
              <div className="orden-limpia__sub">
                {/* V49 — "Etapas de producción" es la herramienta de fábrica; tienda no la ve. */}
                {verEtapas && <section className="card"><OrderEtapasCard orderId={order.id} onUpdated={refresh} /></section>}
                {/* V102 — estimado vs. real de corte (no pinta nada si no se ha cortado). */}
                {verCorte && <section className="card"><OrderCorteResumen order={order} onUpdated={refresh} /></section>}
                {llevaBordado && <section className="card"><OrderBordadosCard order={order} onUpdated={refresh} /></section>}
                {/* V120 / V165 — diseños y "Diseño autorizado" (no se pintan si no hay nada). */}
                {user && <OrderDisenosCard order={order} className="card" />}
                {user && <DisenoAutorizadoCard order={order} onCambio={refresh} />}
                {/* V48/V88 — cantidad surtida: solo terminado y administradores de fábrica. */}
                {verSurtido && <section className="card"><OrderSurtidoCard order={order} onUpdated={refresh} /></section>}
              </div>
            )}
          </SeccionDesplegable>
        )}

        {/* V51 — bitácora interna (nunca sale en los PDF); solo con sesión. */}
        {user && (
          <SeccionDesplegable
            control={secciones}
            id="notas"
            titulo="Notas internas"
            contador={notaPendiente ? 'Pendiente' : order.notas_internas ? 'Resuelta' : null}
          >
            {() => <OrderNotesCard order={order} onUpdated={refresh} sinTitulo />}
          </SeccionDesplegable>
        )}

        <SeccionDesplegable control={secciones} id="historial" titulo="Historial">
          {() => (
            <>
              <h3 className="section-title section-title--small">Estados</h3>
              <StatusHistoryList history={history} />
              {/* V178 — qué cambió, quién y cuándo. */}
              {user && cambios.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <OrderCambiosHistorial cambios={cambios} tiposPorClave={typesByKey} />
                </div>
              )}
            </>
          )}
        </SeccionDesplegable>

        {verAdmin && (
          <SeccionDesplegable control={secciones} id="admin" titulo="Zona de administrador">
            {() => <div className="orden-limpia__admin"><CancelOrderCard order={order} onUpdated={refresh} /></div>}
          </SeccionDesplegable>
        )}
      </div>
    </div>
  )
}
