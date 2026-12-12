import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { errorFecha } from '../../utils/fechasValidas'
import { leerMonto } from '../../utils/cajaChica'
import TipoMovimiento from './TipoMovimiento'

const CLAVE_FECHA = 'salper:caja:fecha'
const hoy = () => format(new Date(), 'yyyy-MM-dd')
function fechaRecordada() {
  try { return sessionStorage.getItem(CLAVE_FECHA) || hoy() } catch { return hoy() }
}

// Captura en una fila, sin mouse: Concepto → Enter → Monto → Enter guarda y
// regresa al concepto con la misma fecha. En Monto, "+" cambia a depósito y
// "-" a cargo. No espera a la base: la página guarda en orden (onGuardar).
// `borrador` = { fecha, concepto, tipo, monto } llena los campos sin guardar.
export default function CapturaRapida({ conceptos, borrador, onGuardar }) {
  const [fecha, setFecha] = useState(fechaRecordada)
  const [concepto, setConcepto] = useState('')
  const [tipo, setTipo] = useState('cargo')
  const [monto, setMonto] = useState('')
  const [error, setError] = useState('')
  const refFecha = useRef(null)
  const refConcepto = useRef(null)
  const refMonto = useRef(null)

  useEffect(() => {
    if (!borrador) return
    setFecha(borrador.fecha)
    setConcepto(borrador.concepto)
    setTipo(borrador.tipo)
    setMonto(borrador.monto)
    setError('')
    refMonto.current?.focus()
  }, [borrador])

  function falta(ref, mensaje) {
    setError(mensaje)
    ref.current?.focus()
    if (ref !== refFecha) ref.current?.select()
  }

  function guardar(e) {
    e.preventDefault()
    if (!concepto.trim()) return falta(refConcepto, 'Escribe el concepto.')
    if (!monto.trim()) return falta(refMonto, '')
    const n = leerMonto(monto)
    if (n === null) return falta(refMonto, 'Revisa el monto: por ejemplo 1,250.50')
    const malaFecha = fecha ? errorFecha(fecha, 'fecha') : 'Pon la fecha.'
    if (malaFecha) return falta(refFecha, malaFecha)

    onGuardar({ fecha, concepto: concepto.trim(), tipo, monto: n })
    try { sessionStorage.setItem(CLAVE_FECHA, fecha) } catch { /* sin almacenamiento: queda en pantalla */ }
    setConcepto('')
    setMonto('')
    setTipo('cargo')
    setError('')
    refConcepto.current?.focus()
  }

  // Se revisa el texto y no la tecla: los teclados de celular no siempre la avisan.
  function cambiarMonto(texto) {
    if (texto.includes('+')) setTipo('deposito')
    else if (/[-−]/.test(texto)) setTipo('cargo')
    setMonto(texto.replace(/[+\-−]/g, ''))
  }

  return (
    <form className="card caja-captura" onSubmit={guardar} noValidate aria-label="Captura rápida">
      <label className="caja-campo caja-captura__fecha">
        <span>Fecha</span>
        <input ref={refFecha} type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>
      <label className="caja-campo caja-captura__concepto">
        <span>Beneficiario / concepto</span>
        <input ref={refConcepto} className="input" value={concepto} onChange={(e) => setConcepto(e.target.value)} list="caja-conceptos" autoComplete="off" autoFocus />
        <datalist id="caja-conceptos">{conceptos.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <TipoMovimiento nombre="caja-tipo-nuevo" valor={tipo} onChange={setTipo} />
      <label className="caja-campo caja-captura__monto">
        <span>Monto</span>
        <input ref={refMonto} className="input" inputMode="decimal" autoComplete="off" placeholder="0.00" value={monto} onChange={(e) => cambiarMonto(e.target.value)} />
      </label>
      <button type="submit" className="btn btn--primary">Guardar</button>
      <p className="caja-captura__pie" role={error ? 'alert' : undefined}>
        {error ? <span className="caja-error">{error}</span> : <span className="caja-captura__ayuda">Enter pasa al monto y Enter otra vez guarda. En Monto, + es depósito y − es cargo.</span>}
      </p>
    </form>
  )
}
