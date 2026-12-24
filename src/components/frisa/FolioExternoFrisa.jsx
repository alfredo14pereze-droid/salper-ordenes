// Folio externo de las órdenes de taller de Frisa (orders.folio_externo), solo
// lectura. V235: ya no se captura; se sigue viendo en las órdenes que lo traen.
export function FolioExternoFrisaCard({ order }) {
  if (order.order_type_key !== 'frisa' || !order.folio_externo) return null
  return (
    <div className="folio-externo-card">
      <h3 className="section-title section-title--small" style={{ margin: 0 }}>Folio externo</h3>
      <p style={{ margin: '6px 0 0' }}><strong>{order.folio_externo}</strong></p>
    </div>
  )
}
