const TIPOS = [
  { key: 'cargo', label: 'Cargo', nota: 'salida' },
  { key: 'deposito', label: 'Depósito', nota: 'entrada' },
]

// Cargo (rojo) / Depósito (verde). Radios reales: Tab entra y las flechas cambian.
export default function TipoMovimiento({ nombre, valor, onChange }) {
  return (
    <div className="caja-tipo" role="radiogroup" aria-label="Tipo de movimiento">
      {TIPOS.map((t) => (
        <label key={t.key} className={`caja-tipo__op caja-tipo__op--${t.key}${valor === t.key ? ' is-activo' : ''}`}>
          <input type="radio" name={nombre} value={t.key} checked={valor === t.key} onChange={() => onChange(t.key)} />
          {t.label} <small>({t.nota})</small>
        </label>
      ))}
    </div>
  )
}
