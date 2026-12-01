import { useId, useState } from 'react'
import BuscadorNombre from './BuscadorNombre'

// Barra de filtros de las listas. Los valores viven en la URL:
//   const filtros = useFiltrosUrl(['q', 'tipo', 'desde', 'hasta'])
//   <BarraFiltros filtros={filtros} placeholder="Buscar folio o cliente…"
//     selects={[{ nombre: 'tipo', etiqueta: 'Tipo', todos: 'Todos', opciones: [{ valor, texto }] }]}
//     fechas={{ desde: 'desde', hasta: 'hasta', etiqueta: 'Entrega' }}
//     mostrando={lista.length} total={todas.length} />
//
// La búsqueda usa el filtro `q` (o el que diga `busqueda`; null = sin caja).
// En celular la búsqueda siempre se ve y lo demás va en "Más filtros ▾".
export default function BarraFiltros({ filtros, busqueda = 'q', placeholder = 'Buscar…', selects = [], fechas = null, mostrando, total, children }) {
  const { valores, poner, limpiar, hayActivos } = filtros
  const [masAbierto, setMasAbierto] = useState(false)
  const idMas = useId()

  const extras = [...selects.map((s) => s.nombre), ...(fechas ? [fechas.desde, fechas.hasta] : [])]
  const activosExtra = extras.filter((n) => valores[n]).length
  const hayExtras = extras.length > 0 || Boolean(children)

  return (
    <div className="barra-filtros" role="search">
      <div className="barra-filtros__fila">
        {busqueda && (
          <div className="barra-filtros__busqueda">
            <BuscadorNombre value={valores[busqueda]} onChange={(v) => poner({ [busqueda]: v })} placeholder={placeholder} />
          </div>
        )}
        {hayExtras && (
          <button
            type="button"
            className="btn btn--secondary barra-filtros__mas"
            aria-expanded={masAbierto}
            aria-controls={idMas}
            onClick={() => setMasAbierto((v) => !v)}
          >
            Más filtros{activosExtra ? ` (${activosExtra})` : ''} {masAbierto ? '▴' : '▾'}
          </button>
        )}
        {hayExtras && (
          <div id={idMas} className={`barra-filtros__extras${masAbierto ? ' barra-filtros__extras--abiertos' : ''}`}>
            {selects.map((s) => {
              // Un valor que llegó por link y ya no está en la lista: se muestra
              // igual, para que se note que está filtrando y se pueda quitar.
              const falta = valores[s.nombre] && !s.opciones.some((o) => String(o.valor) === valores[s.nombre])
              return (
                <label key={s.nombre} className="barra-filtros__campo">
                  <span>{s.etiqueta}</span>
                  <select className="input" value={valores[s.nombre]} onChange={(e) => poner({ [s.nombre]: e.target.value })}>
                    <option value="">{s.todos || 'Todos'}</option>
                    {falta && <option value={valores[s.nombre]}>{valores[s.nombre]}</option>}
                    {s.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                  </select>
                </label>
              )
            })}
            {fechas && (
              <>
                <label className="barra-filtros__campo">
                  <span>{fechas.etiqueta ? `${fechas.etiqueta}: desde` : 'Desde'}</span>
                  <input type="date" className="input" value={valores[fechas.desde]} max={valores[fechas.hasta] || undefined}
                    onChange={(e) => poner({ [fechas.desde]: e.target.value })} />
                </label>
                <label className="barra-filtros__campo">
                  <span>Hasta</span>
                  <input type="date" className="input" value={valores[fechas.hasta]} min={valores[fechas.desde] || undefined}
                    onChange={(e) => poner({ [fechas.hasta]: e.target.value })} />
                </label>
              </>
            )}
            {children}
          </div>
        )}
      </div>
      {(hayActivos || total !== undefined) && (
        <div className="barra-filtros__pie">
          {total !== undefined && <span aria-live="polite">Mostrando {mostrando} de {total}</span>}
          {hayActivos && <button type="button" className="btn btn--ghost btn--small" onClick={limpiar}>Limpiar filtros</button>}
        </div>
      )}
    </div>
  )
}
