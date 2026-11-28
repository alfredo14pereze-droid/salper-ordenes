import { useEffect, useState } from 'react'
import { fetchCreditosPendientes } from '../services/cobroService'

// V227 — "Crédito · $X pendiente" en las tarjetas. Una sola consulta
// (creditos_pendientes) para todas las tarjetas; se vuelve a pedir al minuto
// o cuando alguien entrega/abona (avisarCambioCobro).
let mapa = null // orderId -> { saldo, vencida, credito_fecha_limite, pedido_folio }
let pedidoEn = 0
let enCurso = null
const oyentes = new Set()

async function cargar() {
  if (enCurso) return enCurso
  enCurso = (async () => {
    const { data } = await fetchCreditosPendientes()
    mapa = new Map((data || []).map((c) => [c.order_id, { ...c, saldo: Number(c.saldo) }]))
    pedidoEn = Date.now()
    enCurso = null
    oyentes.forEach((f) => f())
  })()
  return enCurso
}

export function avisarCambioCobro() {
  pedidoEn = 0
  cargar()
}

export function useCreditoOrden(orderId, activo = true) {
  const [, setV] = useState(0)
  useEffect(() => {
    if (!activo) return undefined
    const f = () => setV((v) => v + 1)
    oyentes.add(f)
    if (!mapa || Date.now() - pedidoEn > 60000) cargar()
    return () => oyentes.delete(f)
  }, [activo])
  return activo && mapa ? mapa.get(orderId) || null : null
}
