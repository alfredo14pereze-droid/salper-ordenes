// V226 — Entrega con cobro: lógica del modal (sin UI). El servidor
// (entregar_orden_cobro) vuelve a validar todo; esto solo guía la pantalla.

// Métodos que se ofrecen al cobrar. 'tarjeta' (sin tipo) solo existe en
// pagos viejos y se sigue mostrando con su nombre.
export const METODOS_COBRO = [
  { key: 'efectivo', label: 'Efectivo' },
  { key: 'transferencia', label: 'Transferencia' },
  { key: 'tarjeta_debito', label: 'Tarjeta de débito' },
  { key: 'tarjeta_credito', label: 'Tarjeta de crédito' },
  { key: 'cheque', label: 'Cheque' },
  { key: 'deposito', label: 'Depósito' },
  { key: 'otro', label: 'Otro' },
]

const ETIQUETAS = Object.fromEntries([...METODOS_COBRO, { key: 'tarjeta', label: 'Tarjeta' }].map((m) => [m.key, m.label]))

export function etiquetaMetodo(key) {
  return ETIQUETAS[key] || key || '—'
}

export const TIPOS_PAGO = { anticipo: 'Anticipo', abono: 'Abono', liquidacion: 'Liquidación' }

export function etiquetaTipoPago(tipo) {
  return TIPOS_PAGO[tipo] || 'Anticipo'
}

// $1,250.00
export function pesos(n) {
  const v = Number(n) || 0
  return v.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const centavos = (n) => Math.round((Number(n) || 0) * 100)

export function montoValido(m) {
  const s = String(m ?? '').trim().replace(/,/g, '')
  return /^\d+(\.\d{1,2})?$/.test(s) && Number(s) > 0
}

export function filaVacia(monto = '') {
  return { metodo: 'efectivo', monto: monto === '' ? '' : String(monto), referencia: '' }
}

// Suma de las filas con monto válido, en pesos (redondeada a centavos).
export function sumaPagos(filas) {
  return (filas || []).reduce((s, f) => s + (montoValido(f.monto) ? centavos(String(f.monto).replace(/,/g, '')) : 0), 0) / 100
}

// Estado de las filas contra el resto: { suma, faltan, sobran, exacto, invalidas }.
export function estadoPagos(resto, filas) {
  const suma = sumaPagos(filas)
  const dif = centavos(resto) - centavos(suma)
  const invalidas = (filas || []).filter((f) => !montoValido(f.monto) || !METODOS_COBRO.some((m) => m.key === f.metodo)).length
  return {
    suma,
    faltan: dif > 0 ? dif / 100 : 0,
    sobran: dif < 0 ? -dif / 100 : 0,
    exacto: dif === 0,
    invalidas,
  }
}

// Filas → lo que espera entregar_orden_cobro (sin filas vacías del todo).
export function pagosParaEnviar(filas) {
  return (filas || [])
    .filter((f) => String(f.monto ?? '').trim() !== '')
    .map((f) => ({
      metodo: f.metodo,
      monto: Number(String(f.monto).replace(/,/g, '')),
      referencia: String(f.referencia || '').trim() || null,
    }))
}

// ¿Qué pantalla toca? 'sin_cobro' | 'pagada' | 'cobrar'.
// `soloCredito`: falta precio (bloqueo o pedido incompleto) → no se puede liquidar.
export function casoCobro(c) {
  if (!c) return null
  if (c.caso === 'sin_cobro') return 'sin_cobro'
  const soloCredito = !!c.bloqueo || !!c.total_incompleto
  if (!soloCredito && Number(c.resto) <= 0) return 'pagada'
  return 'cobrar'
}

export function soloCredito(c) {
  return !!c && (!!c.bloqueo || !!c.total_incompleto)
}

// Fecha local AAAA-MM-DD de hoy + n días (atajos 15 / 30 / 60).
export function fechaEnDias(n, hoy = new Date()) {
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n)
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Validación previa al botón de confirmar. Regresa el texto del problema o null.
export function problemaAlConfirmar(c, modo, filas) {
  const caso = casoCobro(c)
  if (caso === 'sin_cobro' || caso === 'pagada') return null
  const conPagos = pagosParaEnviar(filas)
  const est = estadoPagos(c.resto, conPagos)
  if (conPagos.length > 0 && est.invalidas > 0) return 'Revisa los pagos: cada uno necesita método y un monto mayor a cero.'
  if (modo === 'liquidar') {
    if (soloCredito(c)) return 'Falta precio: solo se puede entregar a crédito.'
    if (conPagos.length === 0) return 'Agrega el pago.'
    if (est.sobran > 0) return `Los pagos suman más que el resto (sobran ${pesos(est.sobran)}).`
    if (est.faltan > 0) return `Faltan ${pesos(est.faltan)}.`
    return null
  }
  if (modo === 'credito') {
    if (!soloCredito(c) && conPagos.length > 0 && est.faltan <= 0) return 'El abono cubre todo el resto: usa Liquidar ahora.'
    return null
  }
  return 'Elige cómo se entrega.'
}
