import { useLayoutEffect, useRef } from 'react'
import { fechaTexto } from '../../utils/xlsxEscritor'
import { fechaCelda } from '../../utils/reporte'
import { dinero } from '../../utils/cajaChica'

// Igual que el Sheet. `enfocar` = { id } de lo recién guardado, o {} para ir a
// lo más reciente; cada objeto nuevo mueve el scroll una vez. Sin `onEditar` es solo vista.
export default function TablaMovimientos({ filas, invertido, enfocar, onEditar }) {
  const caja = useRef(null)
  const lista = invertido ? [...filas].reverse() : filas

  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const fila = enfocar.id && el.querySelector(`[data-id="${enfocar.id}"]`)
    // Solo se mueve la tabla (scrollTop), nunca la página: la captura sigue a la vista.
    if (fila) el.scrollTop = fila.offsetTop - el.clientHeight / 2
    else el.scrollTop = invertido ? 0 : el.scrollHeight
  }, [enfocar, invertido])

  return (
    <div className="caja-tabla-wrap" ref={caja} tabIndex={0} role="region" aria-label="Movimientos de caja">
      <table className="simple-table caja-tabla">
        <thead>
          <tr>
            <th>Fecha</th><th>Beneficiario</th>
            <th className="caja-num">Cargos</th><th className="caja-num">Depósitos</th><th className="caja-num">Saldo</th>
            {onEditar && <th><span className="caja-oculto">Acciones</span></th>}
          </tr>
        </thead>
        <tbody>
          {lista.map((m, i) => (
            <tr key={m.id} data-id={m.id}
              className={(m.tipo === 'saldo_inicial' ? 'caja-fila--inicial' : '') + (enfocar.id === m.id ? ' caja-fila--nueva' : '')}>
              <td className={'caja-tabla__fecha' + (lista[i - 1]?.fecha === m.fecha ? ' is-repetida' : '')}>{fechaTexto(fechaCelda(m.fecha))}</td>
              <td className="caja-tabla__concepto">{m.concepto}{m.notas && <small>{m.notas}</small>}</td>
              <td className={'caja-num caja-cargo' + (m.tipo === 'cargo' ? '' : ' is-vacia')}>{m.tipo === 'cargo' && dinero(m.monto)}</td>
              <td className={'caja-num caja-deposito' + (m.tipo === 'deposito' ? '' : ' is-vacia')}>{m.tipo === 'deposito' && dinero(m.monto)}</td>
              <td className="caja-num caja-tabla__saldo">{dinero(m.saldo)}</td>
              {onEditar && <td className="caja-tabla__accion">
                <button type="button" className="btn btn--ghost btn--small" onClick={() => onEditar(m)} aria-label={`Editar ${m.concepto}`}>Editar</button>
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
