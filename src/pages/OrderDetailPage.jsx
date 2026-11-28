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

  return (
    <div className="page page--narrow">
      <Link to="/" className="back-link">
        ← Volver al dashboard
      </Link>

      <div className="order-detail__header">
        <div>
          <h2 className="order-detail__number">
            Orden #{order.order_number} <AyudaModulo id="detalle-orden" />
            {order.folios_externos?.length > 0 && (
              <span style={{ fontSize: '0.55em', color: 'var(--color-muted, #6b6558)', marginLeft: 10 }}>
                (folio{order.folios_externos.length === 1 ? '' : 's'} externo{order.folios_externos.length === 1 ? '' : 's'}:{' '}
                {order.folios_externos.join(', ')})
              </span>
            )}
          </h2>
          <p className="order-detail__client">{order.client_name}</p>
          {order.equipo && <p className="order-detail__client">Equipo: {order.equipo}</p>}
          {order.numero_corte && <p className="order-detail__client">Corte: {order.numero_corte}</p>}
          {order.frisa_producto?.codigo && <p className="order-detail__client">Producto: {order.frisa_producto.codigo}</p>}
          {/* V218 — folio de nuestro control interno (solo Frisa). */}
          {order.order_type_key === 'frisa' && order.folio_externo && <p className="order-detail__client">Folio externo: <strong>{order.folio_externo}</strong></p>}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {order.eliminada_en && <span className="badge badge--danger">Eliminada</span>}
          {order.cancelled_at && <span className="badge badge--danger">Cancelada</span>}
          <TypeBadge type={typesByKey[order.order_type_key]} />
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => handlePreviewPdf('interno')}
            disabled={!!generatingPdf}
          >
            {generatingPdf === 'interno' ? 'Generando…' : 'Descargar PDF'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => handlePreviewPdf('cliente')}
            disabled={!!generatingPdf}
          >
            {generatingPdf === 'cliente' ? 'Generando…' : 'PDF para cliente'}
          </button>
          {order.status === 'completado' && canViewRemision(role) && (
            <button type="button" className="btn btn--secondary" onClick={handlePreviewRemision} disabled={!!generatingPdf}>
              {generatingPdf === 'remision' ? 'Generando…' : 'Descargar remisión'}
            </button>
          )}
        </div>
      </div>
      {pdfError && <p className="form-error">No se pudo generar el PDF: {pdfError.message}</p>}
      {location.state?.folioExternoError && (
        <p className="form-error">La orden se creó, pero no se guardó el folio externo: {location.state.folioExternoError}. Captúralo abajo en "Folio externo".</p>
      )}
      {location.state?.equipoError && (
        <p className="form-error">La orden se creó, pero no se guardó el equipo: {location.state.equipoError}. Captúralo en "Editar".</p>
      )}
      {order.eliminada_en && (
        <p className="form-error">Esta orden fue eliminada — ya no admite cambios de ningún rol.</p>
      )}
      {preview && <PdfPreviewModal blob={preview.blob} fileName={preview.fileName} onClose={() => setPreview(null)} />}

      <AvisoTallasDanadas order={order} />
      <OrderReconfirmBanner order={order} cambios={cambios} tiposPorClave={typesByKey} onUpdated={refresh} />
      {/* V178 — qué cambió, quién y cuándo (cerrado por default). */}
      {user && <OrderCambiosHistorial cambios={cambios} tiposPorClave={typesByKey} />}

      <StatusStepper status={order.status} />

      {/* Lista para entregar: botón grande arriba para confirmar la entrega. */}
      <EntregaRapida order={order} onEntregada={refresh} />

      <div className="order-detail__grid">
        <section className="card">
          <OrderDetailsCard order={order} orderTypes={orderTypes} onUpdated={refresh} />
        </section>

        {/* V218 — folio externo de la orden de taller de Frisa (agregar / editar). */}
        {order.order_type_key === 'frisa' && (
          <section className="card">
            <FolioExternoFrisaCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V51 — bitácora interna, nunca sale en el PDF de cliente ni en
            el interno. Visible para cualquiera con sesión (hasta
            'lectura'), no para invitados. */}
        {user && (
          <section className="card">
            <OrderNotesCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V48 — la foto de referencia se movió hasta arriba (antes vivía
            hasta abajo, después de Historial) para que no se pierda entre
            todas las demás tarjetas — pedido explícito del usuario. */}
        <section className="card">
          {location.state?.photoUploadError && (
            <p className="form-error">
              La orden se creó, pero hubo un problema subiendo las fotos: {location.state.photoUploadError}.
              Puedes intentarlo de nuevo aquí abajo.
            </p>
          )}
          <PhotoGallery order={order} onUpdated={refresh} />
        </section>

        {/* V49 — antes esta tarjeta se montaba para cualquier usuario con
            sesión, aunque StatusChanger/EstimatedDaysCard no tuvieran nada
            que mostrar para su rol (ambos regresan null solos) — se veía
            como un recuadro vacío feo. Ahora solo se monta si el rol
            actual puede hacer algo aquí. */}
        {/* V160 — registro de una entrega forzada (falta de precio/factura). */}
        {user && (canViewFinanzas(role) || canDeliverOrder(role)) && <EntregaForzadaAviso order={order} />}

        {/* Solo si el rol tiene algo que hacer aquí (evita la tarjeta vacía). */}
        {user && !order.eliminada_en && (tieneAccionesDeEstado(role, order) || canSetEstimatedDays(role, order)) && (
          <section className="card">
            <StatusChanger order={order} onUpdated={refresh} />
            <EstimatedDaysCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V49 — "Etapas de producción" es la herramienta real de fábrica
            para avanzar su etapa; para tienda (ventas/contabilidad/
            admin_tienda/tienda) y lectura es puro duplicado de solo
            lectura de lo que ya muestra el stepper de arriba — pedido
            explícito del usuario de quitarlo de esa vista por ser ruido. */}
        {/* V211 — orden de ATR: ¿ya se sumó al inventario? */}
        {user && <AtrEtiquetaOrden order={order} />}

        {user && !order.eliminada_en && canViewEtapas(role) && (
          <section className="card">
            <OrderEtapasCard orderId={order.id} onUpdated={refresh} />
          </section>
        )}

        {user && (
          <section className="card">
            {location.state?.documentError && (
              <p className="form-error">
                La orden se creó, pero hubo un problema subiendo un documento: {location.state.documentError}. Puedes
                intentarlo de nuevo aquí abajo.
              </p>
            )}
            <OrderDocumentsCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V227 — cómo se cobró la entrega, saldo de crédito y "Registrar abono". */}
        {user && canViewFinanzas(role) && order.status === 'completado' && order.order_type_key !== 'frisa' && (
          <section className="card">
            <OrderCobroCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V176 — a qué pedido pertenece la orden (o agregarla a uno). */}
        {user && canViewFinanzas(role) && order.order_type_key !== 'frisa' && (
          <section className="card">
            {location.state?.pedidoError && <p className="form-error">{location.state.pedidoError}</p>}
            <PedidoDeOrdenCard order={order} onUpdated={refresh} />
          </section>
        )}

        {user && canViewFinanzas(role) && (
          <section className="card">
            <OrderFacturacionCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V155 — las órdenes de Frisa no llevan precio ni anticipos. */}
        {user && canViewFinanzas(role) && order.order_type_key !== 'frisa' && (
          <section className="card">
            {location.state?.anticipoError && (
              <p className="form-error">
                La orden se creó, pero hubo un problema guardando el anticipo: {location.state.anticipoError}. Puedes
                registrarlo de nuevo aquí abajo.
              </p>
            )}
            <OrderPaymentsCard order={order} onUpdated={refresh} />
          </section>
        )}

        <section className="card card--placeholders">
          <OrderItemsCard order={order} onUpdated={refresh} />
        </section>

        {/* V102 — Parte 4: estimado vs. real de corte, exclusivo
            admin_fabrica/admin_general (mismo candado que Inventario de
            tela) — el componente mismo no se muestra si la orden todavía
            no se ha cortado. */}
        {user && canGestionarInventarioTela(role) && (
          <section className="card">
            <OrderCorteResumen order={order} onUpdated={refresh} />
          </section>
        )}

        {order.items?.some((it) => it.lleva_bordado) && (
          <section className="card">
            <OrderBordadosCard order={order} onUpdated={refresh} />
          </section>
        )}

        {/* V120 — diseños (propuestas y final). Los sube sublimado desde su
            vista de estación; aquí los ve cualquier sesión y los pueden
            subir admin_fabrica/admin_general. La tarjeta no se pinta si no
            hay diseños ni permiso para subirlos. */}
        {user && <OrderDisenosCard order={order} className="card" />}
        {/* V165 — "Diseño autorizado" (solo sublimación). */}
        {user && <DisenoAutorizadoCard order={order} onCambio={refresh} />}

        {/* V48 — "Cantidad surtida" es demasiado ruido visual para quien
            solo consulta la orden (comparación pedido/surtido por cada
            talla de cada prenda) y además no es información que le sirva a
            nadie fuera de terminado — pedido explícito del usuario: que
            solo terminado (y admin_fabrica/admin_general) puedan siquiera
            VERLA, no solo editarla. V88 — canViewSurtido abre la tarjeta
            también a admin_fabrica_lectura; adentro, OrderSurtidoCard sigue
            usando canManageSurtido (que no lo incluye) para decidir si las
            celdas son editables o de solo lectura. */}
        {order.items?.length > 0 && canViewSurtido(role) && (
          <section className="card">
            <OrderSurtidoCard order={order} onUpdated={refresh} />
          </section>
        )}

        <section className="card">
          <h3 className="section-title section-title--small">Historial de estados</h3>
          <StatusHistoryList history={history} />
        </section>

        {(canCancelOrder(role) || canDeleteOrder(role)) && !order.eliminada_en && (
          <section className="card card--placeholders">
            <CancelOrderCard order={order} onUpdated={refresh} />
          </section>
        )}
      </div>
    </div>
  )
}
