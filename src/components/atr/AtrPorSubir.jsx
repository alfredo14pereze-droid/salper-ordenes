import ExportarBoton from '../common/ExportarBoton'
import { reporteAtrPorSubir } from '../../utils/reportesPantallas'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, Loading } from '../common/States'
import { fetchAtrEnTaller, fetchAtrPorSubir, fetchAtrSubidasRecientes } from '../../services/atrService'
import { formatDate, formatDateTime } from '../../utils/dates'
import AtrSubirModal from './AtrSubirModal'
import { propuestaSubida, totalesRecepcion } from '../../utils/atrOc'

const n = (x) => Number(x || 0).toLocaleString('es-MX')

// V224 — "Por subir" (como Frisa → Restock → Por entrar): órdenes de ATR con
// Terminado completado que todavía no se suben a bodega. Al subirlas entran al
// inventario. Abajo, lo subido en los últimos 15 días.
export default function AtrPorSubir({ puedeSubir = false }) {
  const [filas, setFilas] = useState(null)
  const [taller, setTaller] = useState([]) // V233: sin terminar, para recibir una parte
  const [recientes, setRecientes] = useState([])
  const [error, setError] = useState(null)
  const [abierta, setAbierta] = useState(null)
  const [parcial, setParcial] = useState(null)
  const [aviso, setAviso] = useState(null)

  const cargar = useCallback(async () => {
    setError(null)
    const [a, b, c] = await Promise.all([fetchAtrPorSubir(), fetchAtrSubidasRecientes(15), fetchAtrEnTaller()])
    if (a.error || b.error || c.error) return setError(a.error || b.error || c.error)
    setTaller(c.data || [])
    setFilas(a.data || [])
    setRecientes(b.data || [])
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (error) return <ErrorState error={error} onRetry={cargar} />
  if (!filas) return <Loading />

  const obtenerReporte = () => reporteAtrPorSubir(filas.map((fila) => {
    const { sinSurtido, cantidades } = propuestaSubida(fila.lineas)
    return { fila, sinSurtido, pedidas: cantidades.reduce((a, b) => a + b, 0) }
  }), recientes)

  return (
    <div>
      {aviso && <p className="atr-aviso atr-aviso--ok"><span>{aviso}</span></p>}
      <p className="atr-muted">
        Órdenes de ATR terminadas que falta subir a bodega. Las piezas entran al inventario hasta que se toca <strong>Subir a bodega</strong>.
      </p>
      <div className="acciones-titulo">
        <ExportarBoton compacto nombreArchivo="ATR - Por subir" vacio={!filas.length && !recientes.length} obtenerReporte={obtenerReporte} />
      </div>
      {filas.length === 0 ? (
        <EmptyState>No hay órdenes por subir: todo lo terminado ya está en bodega.</EmptyState>
      ) : (
        <div className="atr-subir-lista">
          {filas.map((f) => (
            <div key={f.order_id} className="card atr-subir-tarjeta">
              <div className="atr-subir-tarjeta__fila1">
                <Link to={`/orden/${f.order_id}`} className="atr-subir-tarjeta__folio">{f.order_number}</Link>
                <span className="atr-subir-tarjeta__estado">Por subir</span>
              </div>
              <span className="atr-muted">
                {propuestaSubida(f.lineas).sinSurtido
                  ? `${n(propuestaSubida(f.lineas).cantidades.reduce((a, b) => a + b, 0))} piezas pedidas (sin surtido capturado)`
                  : `${n(f.piezas)} piezas surtidas`}
                {f.terminado_en ? ` · terminada ${formatDateTime(f.terminado_en)}` : ''}
                {f.requested_delivery_date ? ` · entrega ${formatDate(f.requested_delivery_date)}` : ''}
              </span>
              {f.prendas_sin_ligar > 0 && (
                <span className="atr-etiqueta__aviso">
                  {f.prendas_sin_ligar === 1 ? '1 prenda no viene' : `${f.prendas_sin_ligar} prendas no vienen`} del catálogo de ATR y no se sube
                  {f.prendas_sin_ligar === 1 ? '' : 'n'}.
                </span>
              )}
              <Recibidas lineas={f.lineas} />
              {puedeSubir && (
                <div className="atr-acciones">
                  <button type="button" className="btn btn--primary" onClick={() => { setAviso(null); setAbierta(f) }}>Subir a bodega</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {taller.length > 0 && (
        <>
          <h3 className="section-title section-title--small atr-subir-recientes__titulo">En el taller</h3>
          <p className="atr-muted">Si ya hay piezas listas y la orden no termina, toca <strong>Recibir parcial</strong>: entran al inventario y la orden sigue abierta.</p>
          <div className="atr-subir-lista">
            {taller.map((f) => {
              const t = totalesRecepcion(f.lineas)
              return (
                <div key={f.order_id} className="card atr-subir-tarjeta">
                  <div className="atr-subir-tarjeta__fila1">
                    <Link to={`/orden/${f.order_id}`} className="atr-subir-tarjeta__folio">{f.order_number}</Link>
                  </div>
                  <span className="atr-muted">{n(t.pedidas)} piezas{f.requested_delivery_date ? ` · entrega ${formatDate(f.requested_delivery_date)}` : ''}</span>
                  <Recibidas lineas={f.lineas} />
                  {puedeSubir && t.faltan > 0 && (
                    <div className="atr-acciones">
                      <button type="button" className="btn btn--secondary" onClick={() => { setAviso(null); setParcial(f) }}>Recibir parcial</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {recientes.length > 0 && (
        <>
          <h3 className="section-title section-title--small atr-subir-recientes__titulo">Subidas en los últimos 15 días</h3>
          <div className="atr-tabla-wrap">
            <table className="simple-table atr-tabla">
              <thead>
                <tr><th>Orden</th><th>Cuándo</th><th>Quién</th><th className="atr-num">Piezas</th></tr>
              </thead>
              <tbody>
                {recientes.map((r) => (
                  <tr key={`${r.order_id}|${r.subido_en}`}>
                    <td><Link to={`/orden/${r.order_id}`}>{r.order_number}</Link>{r.notas ? <div className="atr-muted">{r.notas}</div> : null}</td>
                    <td>{formatDateTime(r.subido_en)}</td>
                    <td>{r.usuario_nombre || '—'}</td>
                    <td className="atr-num">{n(r.piezas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {abierta && (
        <AtrSubirModal
          orden={abierta}
          onClose={() => setAbierta(null)}
          onListo={(msg) => { setAbierta(null); setAviso(msg); cargar() }}
        />
      )}
      {parcial && (
        <AtrSubirModal parcial orden={parcial} onClose={() => setParcial(null)}
          onListo={(msg) => { setParcial(null); setAviso(msg); cargar() }} />
      )}
    </div>
  )
}

function Recibidas({ lineas }) {
  const t = totalesRecepcion(lineas)
  if (!t.recibidas) return null
  return <span><strong>Recibidas {n(t.recibidas)} de {n(t.pedidas)}</strong> · faltan {n(t.faltan)}</span>
}
