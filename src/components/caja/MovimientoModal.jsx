import { useState } from 'react'
import Modal from '../talleros/Modal'
import TipoMovimiento from './TipoMovimiento'
import { errorFecha } from '../../utils/fechasValidas'
import { formatDateTime } from '../../utils/dates'
import { dinero, leerMonto } from '../../utils/cajaChica'

// Editar o eliminar un movimiento. El saldo inicial solo se edita.
export default function MovimientoModal({ movimiento: m, nombres, onEditar, onEliminar, onClose }) {
  const inicial = m.tipo === 'saldo_inicial'
  const [fecha, setFecha] = useState(m.fecha)
  const [concepto, setConcepto] = useState(m.concepto)
  const [tipo, setTipo] = useState(m.tipo)
  const [monto, setMonto] = useState(Number(m.monto).toFixed(2))
  const [notas, setNotas] = useState(m.notas || '')
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const quien = (id) => nombres[id] || 'usuario desconocido'

  async function correr(accion) {
    setOcupado(true)
    setError('')
    const err = await accion()
    if (err) {
      setError(err.message || 'No se pudo guardar.')
      setOcupado(false)
    }
  }

  function guardar(e) {
    e.preventDefault()
    if (ocupado) return
    const n = leerMonto(monto)
    if (!concepto.trim()) return setError('Escribe el concepto.')
    if (n === null) return setError('Revisa el monto: por ejemplo 1,250.50')
    const malaFecha = fecha ? errorFecha(fecha, 'fecha') : 'Pon la fecha.'
    if (malaFecha) return setError(malaFecha)
    correr(() => onEditar(m.id, { fecha, concepto: concepto.trim(), tipo, monto: n, notas: notas.trim() }))
  }

  return (
    <Modal title={confirmando ? 'Eliminar movimiento' : inicial ? 'Editar saldo inicial' : 'Editar movimiento'} onClose={onClose}>
      {confirmando ? (
        <div className="caja-modal">
          <p>
            ¿Eliminar <strong>{m.concepto}</strong> por <strong>{dinero(m.monto)}</strong> ({m.tipo === 'cargo' ? 'cargo' : 'depósito'})?
            Los saldos de ahí en adelante se recalculan.
          </p>
          {error && <p className="caja-error" role="alert">{error}</p>}
          <div className="caja-modal__acciones">
            <button type="button" className="btn btn--secondary" onClick={() => setConfirmando(false)} disabled={ocupado}>No, regresar</button>
            <button type="button" className="btn btn--primary caja-modal__si" onClick={() => correr(() => onEliminar(m.id))} disabled={ocupado}>
              {ocupado ? 'Eliminando…' : 'Sí, eliminar'}
            </button>
          </div>
        </div>
      ) : (
        <form className="caja-modal" onSubmit={guardar} noValidate>
          <label className="caja-campo"><span>Fecha</span>
            <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="caja-campo"><span>Beneficiario / concepto</span>
            <input className="input" value={concepto} onChange={(e) => setConcepto(e.target.value)} />
          </label>
          {!inicial && <TipoMovimiento nombre="caja-tipo-editar" valor={tipo} onChange={setTipo} />}
          <label className="caja-campo"><span>Monto</span>
            <input className="input" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </label>
          <label className="caja-campo"><span>Notas (opcional)</span>
            <textarea className="input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </label>
          <p className="caja-modal__quien">
            Capturó {quien(m.creado_por)} · {formatDateTime(m.creado_en)}
            {m.editado_en && <><br />Editó {quien(m.editado_por)} · {formatDateTime(m.editado_en)}</>}
          </p>
          <p className="caja-modal__quien">Al guardar se recalculan los saldos posteriores.</p>
          {error && <p className="caja-error" role="alert">{error}</p>}
          <div className="caja-modal__acciones">
            {!inicial && <button type="button" className="btn btn--ghost caja-modal__eliminar" onClick={() => { setError(''); setConfirmando(true) }} disabled={ocupado}>Eliminar…</button>}
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={ocupado}>Cancelar</button>
            <button type="submit" className="btn btn--primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar cambios'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
