import { METODOS_COBRO, filaVacia } from '../../utils/cobroEntrega'

// Filas de pago (método · monto · referencia) con "+ Agregar otro método"
// para pagos mixtos. Lo usan el modal de entrega y "Registrar abono".
export default function PagosFilas({ filas, onChange, disabled = false }) {
  function cambiar(i, campo, valor) {
    onChange(filas.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))
  }
  function quitar(i) {
    onChange(filas.filter((_, j) => j !== i))
  }

  return (
    <div className="pagos-filas">
      {filas.map((f, i) => (
        <div key={i} className="pagos-filas__fila">
          <label className="pagos-filas__campo">
            <span>Método</span>
            <select className="input" value={f.metodo} disabled={disabled} onChange={(e) => cambiar(i, 'metodo', e.target.value)}>
              {METODOS_COBRO.map((m) => (
                <option key={m.key} value={m.key}>{m.label}</option>
              ))}
            </select>
          </label>
          <label className="pagos-filas__campo">
            <span>Monto</span>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={f.monto}
              disabled={disabled}
              onChange={(e) => cambiar(i, 'monto', e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label className="pagos-filas__campo pagos-filas__campo--ref">
            <span>Referencia (opcional)</span>
            <input
              className="input"
              value={f.referencia}
              disabled={disabled}
              onChange={(e) => cambiar(i, 'referencia', e.target.value)}
              placeholder="Folio, últimos 4, núm. de cheque"
            />
          </label>
          {filas.length > 1 && (
            <button type="button" className="item-block__remove pagos-filas__quitar" disabled={disabled} onClick={() => quitar(i)} aria-label="Quitar este pago">
              ×
            </button>
          )}
        </div>
      ))}
      <button type="button" className="btn btn--ghost btn--small" disabled={disabled} onClick={() => onChange([...filas, filaVacia()])}>
        + Agregar otro método
      </button>
    </div>
  )
}
