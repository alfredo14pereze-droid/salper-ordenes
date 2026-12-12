import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDateTime } from '../../utils/dates'
import { DENOMINACIONES, conteoLimpio, diferenciaArqueo, dinero, leerCambio, textoDiferencia, totalContado } from '../../utils/cajaChica'

const VACIO = Object.fromEntries(DENOMINACIONES.map((d) => [d, '']))
const aTexto = (n) => (Number(n) ? String(n) : '')

// Conteo de billetes, igual que la tabla "Dinero" del Sheet. Abre con el último
// arqueo guardado. `onGuardar` regresa el error, o null si quedó.
// Con `soloVer` muestra ese arqueo tal como se guardó, sin campos que cambiar.
export default function PanelArqueo({ soloVer, ultimo, nombres, saldo, onGuardar, onRegistrarDiferencia }) {
  const [conteo, setConteo] = useState(VACIO)
  const [cambio, setCambio] = useState('')
  const [notas, setNotas] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState(null) // { error, texto }
  const tocado = useRef(false)

  // Precarga el último arqueo, salvo que ya se esté contando.
  useEffect(() => {
    if (!ultimo || tocado.current) return
    setConteo(Object.fromEntries(DENOMINACIONES.map((d) => [d, aTexto(ultimo.conteo[d])])))
    setCambio(Number(ultimo.cambio) ? Number(ultimo.cambio).toFixed(2) : '')
  }, [ultimo])

  const limpio = useMemo(() => conteoLimpio(conteo), [conteo])
  const montoCambio = leerCambio(cambio)
  const total = totalContado(limpio, montoCambio ?? 0)
  const diferencia = diferenciaArqueo(total, soloVer && ultimo ? Number(ultimo.saldo_sistema) : saldo)

  function poner(d, texto) {
    tocado.current = true
    setMensaje(null)
    setConteo((c) => ({ ...c, [d]: texto.replace(/\D/g, '').slice(0, 7) }))
  }

  function sumar(d, n) {
    poner(d, aTexto(Math.max(0, limpio[d] + n)))
  }

  async function guardar(e) {
    e.preventDefault()
    if (ocupado || soloVer) return
    if (montoCambio === null) return setMensaje({ error: true, texto: 'Revisa el monto de CAMBIO: por ejemplo 125.50' })
    setOcupado(true)
    setMensaje(null)
    const { data, error } = await onGuardar({ conteo: limpio, cambio: montoCambio, notas: notas.trim() })
    setOcupado(false)
    if (error) return setMensaje({ error: true, texto: `No se guardó: ${error.message}` })
    tocado.current = false
    setNotas('')
    // Lo que respondió la base: es la foto que quedó guardada.
    setMensaje({ error: false, texto: `Arqueo guardado: ${dinero(data.total_contado)} contados, ${textoDiferencia(Number(data.diferencia)).toLowerCase()}.` })
  }

  const pie = (
    <p className="caja-modal__quien">
      {ultimo ? `Último arqueo: ${formatDateTime(ultimo.fecha_hora)}${nombres[ultimo.creado_por] ? ` · ${nombres[ultimo.creado_por]}` : ''}` : 'Todavía no hay arqueos guardados.'}
    </p>
  )
  if (soloVer && !ultimo) return <div className="card caja-arqueo"><h3>Dinero</h3>{pie}</div>

  return (
    <form className={'card caja-arqueo' + (soloVer ? ' is-solo-ver' : '')} onSubmit={guardar} noValidate data-enter-next aria-label="Arqueo de billetes">
      <h3>Dinero</h3>
      <table>
        <thead><tr><th>Denominación</th><th>Cantidad</th><th className="caja-num">Total</th></tr></thead>
        <tbody>
          <tr>
            <th scope="row">CAMBIO</th>
            <td>
              {soloVer ? dinero(montoCambio) : <input className="input" inputMode="decimal" autoComplete="off" placeholder="0.00" value={cambio} aria-label="Cambio, monto directo"
                onFocus={(e) => e.target.select()} onChange={(e) => { tocado.current = true; setMensaje(null); setCambio(e.target.value) }} />}
            </td>
            <td className="caja-num">{montoCambio === null ? '—' : dinero(montoCambio)}</td>
          </tr>
          {DENOMINACIONES.map((d) => (
            <tr key={d}>
              <th scope="row">{d}</th>
              <td>
                {soloVer ? limpio[d] : <span className="caja-paso">
                  <button type="button" tabIndex={-1} onClick={() => sumar(d, -1)} disabled={!limpio[d]} aria-label={`Quitar uno de ${d}`}>−</button>
                  <input className="input" inputMode="numeric" autoComplete="off" placeholder="0" value={conteo[d]} aria-label={`Cantidad de ${d}`}
                    onFocus={(e) => e.target.select()} onChange={(e) => poner(d, e.target.value)} />
                  <button type="button" tabIndex={-1} onClick={() => sumar(d, 1)} aria-label={`Agregar uno de ${d}`}>+</button>
                </span>}
              </td>
              <td className="caja-num">{dinero(limpio[d] * Number(d))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row">Total</th><td className="caja-num" colSpan={2}>{dinero(total)}</td></tr>
          <tr className={diferencia === 0 ? 'is-cuadra' : 'is-diferencia'}>
            <th scope="row">Diferencia</th>
            <td className="caja-num" colSpan={2} aria-live="polite">{textoDiferencia(diferencia)}</td>
          </tr>
        </tfoot>
      </table>

      {!soloVer && diferencia !== 0 && (
        <button type="button" className="btn btn--secondary btn--small" onClick={() => onRegistrarDiferencia(diferencia)}>
          Registrar diferencia como movimiento
        </button>
      )}
      {!soloVer && <>
      <label className="caja-campo"><span>Notas (opcional)</span>
        <input className="input" value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>
      <button type="submit" className="btn btn--primary" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar arqueo'}</button>
      </>}
      {mensaje && <p className={mensaje.error ? 'caja-error' : undefined} role={mensaje.error ? 'alert' : 'status'}>{mensaje.texto}</p>}
      {pie}
    </form>
  )
}
