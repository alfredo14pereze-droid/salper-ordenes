import { errorFecha, FECHA_MAXIMA, FECHA_MINIMA } from '../../utils/fechasValidas'
import { useState } from 'react'
import { updateOrderDetails, setOrdenNumeroCorte, setOrdenEquipo } from '../../services/ordersService'
import { formatDate, computeProductionWindow } from '../../utils/dates'
import { useAuth } from '../../contexts/AuthContext'
import { canEditOrder } from '../../utils/permissions'
import OrderTypeSelect from './OrderTypeSelect'
import { TIPO_VENTA_MOSTRADOR } from '../../lib/constants'
import { esOrdenMaquila } from '../../utils/maquila'
import { esOrdenFrisa } from '../../utils/frisa'
import FrisaSecuencia from './FrisaSecuencia'
import FoliosExternosField from './FoliosExternosField'

// Datos generales de la orden. Si el rol actual puede editarla (ventas y
// administradores de tienda — ver canEditOrder), aparece un botón "Editar" que cambia a un formulario;
// si no, es de solo lectura. La validación real vive en el servidor
// (update_order_details), esto solo decide qué mostrar.
// sinTitulo (2026-12-11): dentro de la sección desplegable «Detalles» del
// detalle de orden solo queda el botón Editar.
export default function OrderDetailsCard({ order, orderTypes, onUpdated, sinTitulo = false }) {
  const { role } = useAuth()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    clientName: order.client_name,
    clientTelefono: order.client_telefono || '',
    clientCorreo: order.client_correo || '',
    orderTypeKey: order.order_type_key,
    description: order.description || '',
    requestedDeliveryDate: order.requested_delivery_date,
    foliosExternos: order.folios_externos || [],
    numeroCorte: order.numero_corte || '',
    equipo: order.equipo || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const productionWindow = computeProductionWindow(order)
  const editable = canEditOrder(role, order)
  // V143 — maquila: el cliente y el tipo no se cambian (el producto y sus
  // procesos son de ese cliente); sí se puede corregir el número de corte.
  const esMaquila = esOrdenMaquila(order.order_type_key)
  // V155 — Frisa: cliente "Frisa" fijo y tipo fijo (el servidor lo fuerza).
  const esFrisa = esOrdenFrisa(order.order_type_key)

  function updateField(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function startEditing() {
    setForm({
      clientName: order.client_name,
      clientTelefono: order.client_telefono || '',
      clientCorreo: order.client_correo || '',
      orderTypeKey: order.order_type_key,
      description: order.description || '',
      requestedDeliveryDate: order.requested_delivery_date,
      foliosExternos: order.folios_externos || [],
      numeroCorte: order.numero_corte || '',
      equipo: order.equipo || '',
    })
    setError(null)
    setEditing(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    const fechaMal = errorFecha(form.requestedDeliveryDate, 'fecha de entrega')
    if (fechaMal) {
      setError(new Error(fechaMal))
      return
    }
    setSaving(true)
    setError(null)

    if (esMaquila && form.numeroCorte.trim() !== (order.numero_corte || '')) {
      if (!form.numeroCorte.trim()) {
        setSaving(false)
        setError(new Error('Falta el número de corte.'))
        return
      }
      const { error: corteError } = await setOrdenNumeroCorte(order.id, form.numeroCorte.trim())
      if (corteError) {
        setSaving(false)
        setError(corteError)
        return
      }
    }

    if (form.equipo.trim() !== (order.equipo || '')) {
      const { error: equipoError } = await setOrdenEquipo(order.id, form.equipo.trim())
      if (equipoError) {
        setSaving(false)
        setError(equipoError)
        return
      }
    }

    const { error: saveError } = await updateOrderDetails(order.id, form)
    setSaving(false)

    if (saveError) {
      setError(saveError)
      return
    }
    setEditing(false)
    onUpdated?.()
  }

  if (editing) {
    return (
      <form className="order-form" onSubmit={handleSave}>
        <h3 className="section-title section-title--small">Editar orden</h3>
        <label>
          Cliente
          <input
            type="text"
            className="input"
            value={form.clientName}
            onChange={(e) => updateField('clientName', e.target.value)}
            disabled={order.order_type_key === TIPO_VENTA_MOSTRADOR || esMaquila || esFrisa}
            title={
              order.order_type_key === TIPO_VENTA_MOSTRADOR
                ? 'Las órdenes de Venta Mostrador siempre van al cliente Salper.'
                : esMaquila
                  ? 'En una orden de maquila el cliente no se cambia: el producto es de su catálogo.'
                  : esFrisa
                    ? 'Las órdenes de Frisa siempre van al cliente Frisa.'
                    : undefined
            }
          />
        </label>
        {(order.order_type_key === 'sublimacion' || !!order.equipo) && (
          <label>
            Equipo
            <input type="text" className="input" value={form.equipo} onChange={(e) => updateField('equipo', e.target.value)} placeholder="Opcional" />
          </label>
        )}
        {esMaquila && (
          <label>
            Número de corte
            <input type="text" className="input" value={form.numeroCorte} onChange={(e) => updateField('numeroCorte', e.target.value)} />
          </label>
        )}
        <div className="form-row">
          <label>
            Teléfono del cliente
            <input
              type="tel"
              className="input"
              value={form.clientTelefono}
              onChange={(e) => updateField('clientTelefono', e.target.value)}
              placeholder="Opcional"
            />
          </label>
          <label>
            Correo del cliente
            <input
              type="email"
              className="input"
              value={form.clientCorreo}
              onChange={(e) => updateField('clientCorreo', e.target.value)}
              placeholder="Opcional"
            />
          </label>
        </div>
        <div>
          <span className="field-label" style={{ marginBottom: 6, display: 'block' }}>
            Folios externos (control anterior)
          </span>
          <FoliosExternosField value={form.foliosExternos} onChange={(v) => updateField('foliosExternos', v)} />
        </div>
        <div>
          <span className="field-label" style={{ marginBottom: 6, display: 'block' }}>
            Tipo de orden
          </span>
          {esMaquila || esFrisa ? (
            <input type="text" className="input" value={esFrisa ? 'Frisa' : 'Maquila'} disabled readOnly />
          ) : (
            <OrderTypeSelect
              orderTypes={orderTypes.filter((t) => !esOrdenMaquila(t.key) && !esOrdenFrisa(t.key))}
              value={form.orderTypeKey}
              onChange={(key) => updateField('orderTypeKey', key)}
            />
          )}
        </div>
        <label>
          Fecha de entrega solicitada
          <input
            type="date"
            className="input"
            value={form.requestedDeliveryDate}
            min={FECHA_MINIMA}
            max={FECHA_MAXIMA}
            onChange={(e) => updateField('requestedDeliveryDate', e.target.value)}
          />
        </label>
        <label>
          Descripción / especificaciones
          <textarea
            className="input"
            rows={3}
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
          />
        </label>

        {error && <p className="form-error">{error.message}</p>}

        <div className="order-form__actions">
          <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <>
      <div className="section-header">
        {sinTitulo ? <span /> : (
          <h3 className="section-title section-title--small" style={{ marginBottom: 0 }}>
            Detalles
          </h3>
        )}
        {editable && (
          <button type="button" className="btn btn--ghost" onClick={startEditing}>
            Editar
          </button>
        )}
      </div>
      <dl className="detail-list">
        {order.equipo && (
          <div>
            <dt>Equipo</dt>
            <dd>{order.equipo}</dd>
          </div>
        )}
        {order.frisa_producto && (
          <div>
            <dt>Producto Frisa</dt>
            <dd>
              <b>{order.frisa_producto.codigo}</b> — {order.frisa_producto.nombre}
              <FrisaSecuencia order={order} conNotas />
            </dd>
          </div>
        )}
        {order.numero_corte && (
          <div>
            <dt>Número de corte</dt>
            <dd>{order.numero_corte}</dd>
          </div>
        )}
        {order.folios_externos?.length > 0 && (
          <div>
            <dt>Folios externos (control anterior)</dt>
            <dd>{order.folios_externos.join(', ')}</dd>
          </div>
        )}
        {(order.client_telefono || order.client_correo) && (
          <div>
            <dt>Contacto del cliente</dt>
            <dd>
              {order.client_telefono || '—'}
              {order.client_telefono && order.client_correo ? ' · ' : ''}
              {order.client_correo || ''}
            </dd>
          </div>
        )}
        <div>
          <dt>Descripción / especificaciones</dt>
          <dd>{order.description || '—'}</dd>
        </div>
        <div>
          <dt>Fecha de entrega solicitada</dt>
          <dd>{formatDate(order.requested_delivery_date)}</dd>
        </div>
        <div>
          <dt>Tiempo estimado de producción</dt>
          <dd>
            {order.estimated_production_days
              ? `${order.estimated_production_days} día${order.estimated_production_days === 1 ? '' : 's'}`
              : 'Pendiente — lo captura fábrica al confirmar'}
          </dd>
        </div>
        {!!order.estimated_production_days && (
          <div>
            <dt>Ventana de producción estimada</dt>
            <dd>
              {formatDate(productionWindow.start)} → {formatDate(productionWindow.end)}
            </dd>
          </div>
        )}
        <div>
          <dt>Creada</dt>
          <dd>{formatDate(order.created_at)}</dd>
        </div>
        {order.created_by_nombre && (
          <div>
            <dt>Creada por</dt>
            <dd>{order.created_by_nombre}</dd>
          </div>
        )}
      </dl>
    </>
  )
}
