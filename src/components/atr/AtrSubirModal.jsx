import { useState } from 'react'
import Modal from '../talleros/Modal'
import { recibirAtrParcial, subirAtrOrden } from '../../services/atrService'
import AtrBata from './AtrBata'
import { faltaPorRecibir, propuestaSubida, totalesRecepcion } from '../../utils/atrOc'

const n = (x) => Number(x || 0).toLocaleString('es-MX')

// V224 — "Subir a bodega" de una orden de ATR terminada (como en Frisa).
// orden = fila de atr_por_subir: { order_id, order_number, lineas: [{ item_index,
// size_index, producto, color, con_bolsa, talla, pedida, surtida }] }.
// Las piezas vienen con lo surtido en Terminado; se corrigen si subieron menos.
// V233 — parcial: recibe solo lo que ya está listo y la orden sigue abierta.
export default function AtrSubirModal({ orden, parcial = false, onClose, onListo }) {
  const clave = (l) => `${l.item_index}|${l.size_index}`
  const [propuesta] = useState(() => propuestaSubida(orden.lineas))
  const [cant, setCant] = useState(() => Object.fromEntries(orden.lineas.map((l, i) => [clave(l), parcial ? '' : String(propuesta.cantidades[i])])))
  const conPrevias = totalesRecepcion(orden.lineas).recibidas > 0
  const [notas, setNotas] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState(null)
  const total = orden.lineas.reduce((t, l) => t + (Number(cant[clave(l)]) || 0), 0)
  const invalida = orden.lineas.some((l) => !(parcial ? /^\d*$/ : /^\d+$/).test(String(cant[clave(l)] ?? '').trim()))
  const deMas = (parcial || conPrevias) && orden.lineas.some((l) => (Number(cant[clave(l)]) || 0) > faltaPorRecibir(l))

  async function guardar(e) {
    e.preventDefault()
    setTrabajando(true)
    setError(null)
    const lineas = orden.lineas.map((l) => ({ item_index: l.item_index, size_index: l.size_index, cantidad: Number(cant[clave(l)]) || 0 }))
    const { error: err } = await (parcial ? recibirAtrParcial : subirAtrOrden)(orden.order_id, lineas, notas)
    setTrabajando(false)
    if (err) return setError(err.message)
    if (parcial) return onListo(`Se recibieron ${n(total)} piezas de ${orden.order_number}: ya están en el inventario de ATR. La orden sigue abierta con lo que falta.`)
    if (!total) return onListo(`La orden ${orden.order_number} quedó cerrada: ya se había recibido todo.`)
    onListo(`Se subieron ${n(total)} piezas de ${orden.order_number} a la bodega: ya están en el inventario de ATR.`)
  }

  return (
    <Modal title={`${parcial ? 'Recibir parcial' : 'Subir a bodega'} · ${orden.order_number}`} onClose={onClose}>
      <form className="atr-subir" onSubmit={guardar}>
        {parcial ? (
          <p className="atr-muted">Escribe solo las piezas que ya están en bodega. La orden sigue abierta con lo que falta.</p>
        ) : propuesta.sinSurtido ? (
          <p className="atr-aviso"><span>En Terminado no se capturó lo surtido: vienen las piezas <strong>pedidas</strong>. Revisa que sea lo que de verdad subió.</span></p>
        ) : (
          <p className="atr-muted">Vienen con lo surtido en Terminado. Corrige si subieron menos (merma, defectos).</p>
        )}
        {!parcial && conPrevias && <p className="atr-muted">Ya hubo recepciones parciales: viene solo lo que falta.</p>}
        <p className="atr-muted">Al confirmar entran al inventario de ATR.</p>
        <div className="atr-tabla-wrap">
          <table className="simple-table atr-tabla">
            <thead>
              <tr><th>Producto</th><th>Talla</th><th className="atr-num">Pedidas</th>{!parcial && <th className="atr-num">Surtidas</th>}{(parcial || conPrevias) && <th className="atr-num">Faltan</th>}<th className="atr-num">{parcial ? 'Se reciben' : 'Suben'}</th></tr>
            </thead>
            <tbody>
              {orden.lineas.map((l) => (
                <tr key={clave(l)}>
                  <td><AtrBata producto={l.producto} color={l.color} conBolsa={l.con_bolsa} /></td>
                  <td>{l.talla}</td>
                  <td className="atr-num">{n(l.pedida)}</td>
                  {!parcial && <td className="atr-num">{n(l.surtida)}</td>}
                  {(parcial || conPrevias) && <td className="atr-num">{n(faltaPorRecibir(l))}</td>}
                  <td className="atr-num">
                    <input className="input atr-subir__input" type="number" min="0" step="1" inputMode="numeric"
                      placeholder="0" value={cant[clave(l)]} onChange={(e) => setCant({ ...cant, [clave(l)]: e.target.value })}
                      aria-label={`Piezas que ${parcial ? 'se reciben' : 'suben'} de ${l.producto} ${l.talla}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label>
          <span className="field-label">Notas (opcional)</span>
          <input className="input" value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>
        {deMas && <p className="form-error">Hay un renglón con más piezas de las que faltan.</p>}
        {error && <p className="form-error">{error}</p>}
        <div className="atr-acciones">
          <button type="submit" className="btn btn--primary" disabled={trabajando || invalida || deMas || (total <= 0 && (parcial || !conPrevias))}>
            {trabajando ? 'Guardando…' : parcial ? `Recibir ${n(total)} piezas` : total || !conPrevias ? `Confirmar: subir ${n(total)} piezas` : 'Cerrar la orden sin subir más'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  )
}
