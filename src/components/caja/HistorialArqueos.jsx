import { formatDateTime } from '../../utils/dates'
import { TOPE_CONSULTA } from '../../utils/reporte'
import { dinero, textoConteo, textoDiferencia } from '../../utils/cajaChica'

// Cada arqueo es una foto: no se edita ni se borra. En solo vista no sale quién:
// esos roles no pueden leer los nombres de los demás.
export default function HistorialArqueos({ arqueos, nombres, soloVer }) {
  return (
    <details className="card caja-historial">
      <summary>Historial de arqueos ({arqueos.length})</summary>
      {arqueos.length === 0 ? <p>Todavía no hay arqueos guardados.</p> : (
        <div className="table-scroll">
          <table className="simple-table">
            <thead>
              <tr><th>Fecha</th>{!soloVer && <th>Quién</th>}<th className="caja-num">Total contado</th><th className="caja-num">Saldo sistema</th><th className="caja-num">Diferencia</th><th>Conteo y notas</th></tr>
            </thead>
            <tbody>
              {arqueos.map((a) => (
                <tr key={a.id}>
                  <td>{formatDateTime(a.fecha_hora)}</td>
                  {!soloVer && <td>{nombres[a.creado_por] || '—'}</td>}
                  <td className="caja-num">{dinero(a.total_contado)}</td>
                  <td className="caja-num">{dinero(a.saldo_sistema)}</td>
                  <td className="caja-num"><span className={`caja-dif ${Number(a.diferencia) === 0 ? 'is-cuadra' : 'is-diferencia'}`}>{textoDiferencia(Number(a.diferencia))}</span></td>
                  <td className="caja-historial__conteo">{textoConteo(a)}{a.notas && <strong>{a.notas}</strong>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {arqueos.length >= TOPE_CONSULTA && <p>Se muestran los {TOPE_CONSULTA} más recientes.</p>}
    </details>
  )
}
