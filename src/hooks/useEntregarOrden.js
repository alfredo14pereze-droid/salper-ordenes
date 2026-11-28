import { createElement, useState } from 'react'
import { createPortal } from 'react-dom'
import EntregaCobroModal from '../components/orders/EntregaCobroModal'

// "Confirmar entrega al cliente". Desde V226 abre el modal de entrega y cobro
// (EntregaCobroModal), que hace todo: sin cobro, liquidar, crédito, y
// "de todos modos" con motivo cuando falta precio (V160).
// Lo usan StatusChanger y EntregaRapida (detalle y tarjetas de la lista).
// El modal va en un portal (para que una tarjeta no lo recorte); los clics
// siguen subiendo por el árbol de React, así que EntregaRapida los detiene.
export function useEntregarOrden(order, onEntregada) {
  const [abierto, setAbierto] = useState(false)
  const modal = abierto
    ? createPortal(createElement(EntregaCobroModal, { order, onClose: () => setAbierto(false), onEntregada }), document.body)
    : null
  return { saving: false, entregar: () => setAbierto(true), modal }
}
