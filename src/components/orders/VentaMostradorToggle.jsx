// Fase 1A — "Venta de mostrador" para TODA la orden (antes era por talla).
// Si está activo no se pide precio unitario, anticipo ni factura, y la orden
// se puede entregar sin ellos. En la base se sigue guardando por línea
// (todas las líneas de la orden quedan como de mostrador).
// 2026-12-11 — `compacto` (Nueva orden): un solo renglón; el texto de ayuda
// solo sale si está activo o si hay una nota que avisar.
export default function VentaMostradorToggle({ checked, onChange, disabled = false, nota = null, compacto = false }) {
  const texto = nota || (checked ? 'Toda la orden: sin precio, anticipo ni factura.' : compacto ? null : 'Actívalo si toda la orden es de mostrador.')
  return (
    <label className={'mostrador-toggle' + (checked ? ' mostrador-toggle--on' : '') + (compacto ? ' mostrador-toggle--compacto' : '')}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="mostrador-toggle__switch" aria-hidden="true" />
      <span className="mostrador-toggle__texto">
        <b>Venta de mostrador</b>
        {texto && <span>{texto}</span>}
      </span>
    </label>
  )
}
