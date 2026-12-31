import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchOperacionesTodas } from '../../services/produccionService'
import { proponerOperaciones } from '../../services/prendaOperacionesService'
import { guardarCotizacionHoja } from '../../services/cotizacionesService'
import { achicarImagen } from '../../utils/achicarImagen'
import { folioValido } from '../../utils/cotizarHoja'
import { agruparPorParte, cotizar, sinTiempo, validarOperadoras, validarPiezas } from './calculos'
import { GuardarCotizacion, PasoLote, Resultado, num } from './partes'
import './cotizador.css'

// V237 — Cotizar desde fotos de la prenda: la IA propone operaciones del
// catálogo, la persona las revisa (marca, desmarca o agrega) y cotiza. Se
// guarda igual que una hoja subida (V191), porque puede mezclar prendas.

const MAX_FOTOS = 4
const TIPOS = ['image/jpeg', 'image/png', 'image/webp']
let siguiente = 1

export default function CotizarDesdeFotos({ onGuardada }) {
  const [catalogo, setCatalogo] = useState(null)
  const [error, setError] = useState(null)
  const [fotos, setFotos] = useState([]) // [{ id, file, url }]
  const [prenda, setPrenda] = useState('')
  const [preparando, setPreparando] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [errorFotos, setErrorFotos] = useState(null)
  const [propuesta, setPropuesta] = useState(null)
  const [marcadas, setMarcadas] = useState(() => new Set())
  const [agregadas, setAgregadas] = useState([]) // folios agregados a mano
  const [verTodas, setVerTodas] = useState(false)
  const [nuevoFolio, setNuevoFolio] = useState('')
  const [errorFolio, setErrorFolio] = useState(null)
  const [piezas, setPiezas] = useState('')
  const [operadoras, setOperadoras] = useState('')
  const [vuelta, setVuelta] = useState(0) // reinicia el nombre al leer otra prenda
  const urls = useRef(new Set())

  useEffect(() => {
    fetchOperacionesTodas().then(({ data, error: err }) => {
      if (err) setError(err.message)
      else setCatalogo((data || []).filter((o) => o.activa))
    })
    const vivas = urls.current
    return () => vivas.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const prendas = useMemo(() => [...new Set((catalogo || []).map((o) => o.prenda))].sort(), [catalogo])
  const porFolio = useMemo(() => new Map((catalogo || []).map((o) => [Number(o.folio), o])), [catalogo])
  const detalle = useMemo(() => new Map((propuesta?.operaciones || []).map((o) => [o.folio, o])), [propuesta])

  async function agregarFotos(e) {
    const archivos = [...(e.target.files || [])]
    e.target.value = ''
    if (!archivos.length) return
    setErrorFotos(null)
    setPreparando(true)
    const listas = await Promise.all(archivos.slice(0, MAX_FOTOS - fotos.length).map((f) => achicarImagen(f, { lado: 1600, desde: 400 * 1024 })))
    setPreparando(false)
    const buenas = listas.filter((f) => TIPOS.includes(f.type))
    if (buenas.length < listas.length) setErrorFotos('Una foto no se pudo usar: súbela en JPG, PNG o WEBP.')
    else if (archivos.length > MAX_FOTOS - fotos.length) setErrorFotos(`Son máximo ${MAX_FOTOS} fotos: se quedaron las primeras.`)
    const nuevas = buenas.map((file) => {
      const url = URL.createObjectURL(file)
      urls.current.add(url)
      return { id: siguiente++, file, url }
    })
    setFotos((fs) => [...fs, ...nuevas])
  }
  function quitarFoto(foto) {
    URL.revokeObjectURL(foto.url)
    urls.current.delete(foto.url)
    setFotos((fs) => fs.filter((f) => f.id !== foto.id))
  }

  async function proponer() {
    setLeyendo(true)
    setErrorFotos(null)
    const { data, error: err } = await proponerOperaciones(fotos.map((f) => f.file), prenda)
    setLeyendo(false)
    if (err) return setErrorFotos(err.message)
    setPropuesta(data)
    setMarcadas(new Set(data.operaciones.map((o) => o.folio)))
    setAgregadas([])
    setVerTodas(false)
    setVuelta((n) => n + 1)
  }

  function marcar(folio) {
    setMarcadas((prev) => {
      const n = new Set(prev)
      if (n.has(folio)) n.delete(folio)
      else n.add(folio)
      return n
    })
  }
  function agregarFolio(e) {
    e.preventDefault()
    const folio = folioValido(nuevoFolio)
    if (folio == null || !porFolio.has(folio)) return setErrorFolio('Ese folio no está activo en el catálogo.')
    setErrorFolio(null)
    setAgregadas((l) => (l.includes(folio) ? l : [...l, folio]))
    setMarcadas((prev) => new Set(prev).add(folio))
    setNuevoFolio('')
  }

  if (error) return <p className="form-error">{error}</p>
  if (!catalogo) return <p className="template-hint">Cargando catálogo de operaciones…</p>

  const titulo = propuesta?.prenda || ''
  // Las desmarcadas se quedan en la lista, para poder volver a marcarlas.
  const visibles = catalogo.filter((o) => detalle.has(o.folio) || agregadas.includes(o.folio) || marcadas.has(o.folio) || (verTodas && o.prenda === titulo))
  const partes = agruparPorParte(visibles)
  const seleccionadas = catalogo.filter((o) => marcadas.has(o.folio))
  const porConfirmar = seleccionadas.filter((o) => detalle.get(o.folio)?.certeza === 'confirmar').length
  const r = cotizar(seleccionadas, piezas, operadoras)
  const listaParaGuardar = seleccionadas.length > 0 && !validarPiezas(piezas) && !validarOperadoras(operadoras)
  const ocupado = leyendo || preparando

  return (
    <div className="cotizador">
      <p className="produccion__aviso cotizador__leyenda">Solo costo de destajo. No incluye sueldo base, indirectos ni margen.</p>

      <section className="card cotizador__paso">
        <h3 className="section-title section-title--small">1. Fotos de la prenda</h3>
        <p className="template-hint">Sube de 1 a {MAX_FOTOS} fotos de la misma prenda: frente, espalda, interior y detalles. Entre más se vean las costuras, mejor.</p>
        {fotos.length > 0 && (
          <ul className="cotizador__fotos">
            {fotos.map((f, i) => (
              <li key={f.id}>
                <img src={f.url} alt={`Foto ${i + 1} de la prenda`} />
                <button type="button" className="btn btn--ghost btn--small" disabled={ocupado} onClick={() => quitarFoto(f)}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="cotizador__campos">
          <label>
            Prenda
            <select className="input" value={prenda} disabled={ocupado} onChange={(e) => setPrenda(e.target.value)}>
              <option value="">Que la reconozca sola</option>
              {prendas.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="cotizador__subir cotizador__subir--fotos">
          {fotos.length < MAX_FOTOS && (
            <label className={'btn ' + (fotos.length ? 'btn--secondary' : 'btn--primary')} style={{ opacity: ocupado ? 0.6 : 1, cursor: ocupado ? 'wait' : 'pointer' }}>
              {preparando ? 'Preparando…' : fotos.length ? '+ Agregar foto' : 'Subir fotos'}
              <input type="file" accept="image/*" multiple hidden disabled={ocupado} onChange={agregarFotos} />
            </label>
          )}
          {fotos.length > 0 && (
            <button type="button" className="btn btn--primary" disabled={ocupado} onClick={proponer}>
              {leyendo ? 'Revisando la prenda…' : propuesta ? 'Volver a proponer' : 'Proponer operaciones'}
            </button>
          )}
        </div>
        {leyendo && <p className="template-hint" role="status">Puede tardar hasta un par de minutos. No cierres esta pantalla.</p>}
        {propuesta && !leyendo && <p className="template-hint">«Volver a proponer» reemplaza la lista y los cambios que le hayas hecho.</p>}
        {errorFotos && <p className="form-error">{errorFotos}</p>}
      </section>

      {propuesta && (
        <section className="card cotizador__paso">
          <h3 className="section-title section-title--small">2. Revisa las operaciones{titulo ? ` — ${titulo}` : ''}</h3>
          <p className="produccion__aviso">
            Es una propuesta hecha con las fotos: puede faltar o sobrar algo. Revísala antes de cotizar.
            {!propuesta.conReglas && ' Esta prenda todavía no tiene reglas del taller, revísala con más cuidado.'}
          </p>
          {propuesta.rasgos.length > 0 && (
            <p className="template-hint">
              <strong>Lo que se vio:</strong> {propuesta.rasgos.join(' · ')}
            </p>
          )}
          {propuesta.preguntas.length > 0 && (
            <div className="cotizador__preguntas">
              <strong>Falta saber:</strong>
              <ul>
                {propuesta.preguntas.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <p>
            <strong>
              {seleccionadas.length} {seleccionadas.length === 1 ? 'operación marcada' : 'operaciones marcadas'}
            </strong>
            {porConfirmar > 0 && <span className="cotizador__estado--aviso"> · {porConfirmar} por confirmar</span>}
          </p>
          {partes.map(({ parte, operaciones }) => (
            <div key={parte} className="cotizador__parte">
              <strong>{parte}</strong>
              <ul className="cotizador__ops">
                {operaciones.map((o) => {
                  const d = detalle.get(o.folio)
                  return (
                    <li key={o.folio}>
                      <label>
                        <input type="checkbox" checked={marcadas.has(o.folio)} onChange={() => marcar(o.folio)} />
                        <span className="cotizador__folio">{o.folio}</span>
                        <span className="cotizador__op">
                          {o.operacion}
                          {o.prenda !== titulo && <span className="template-hint"> · {o.prenda}</span>}
                          {d?.certeza === 'confirmar' && (
                            <span className="cotizador__confirmar">
                              <span className="cotizador__estado cotizador__estado--aviso">Por confirmar</span>
                              {d.motivo && ` ${d.motivo}`}
                            </span>
                          )}
                        </span>
                        <span className="cotizador__seg">{sinTiempo(o) ? <span className="cotizador__alerta">⚠ sin tiempo</span> : `${num(Number(o.segundos))} seg`}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          <form className="cotizador__agregar" onSubmit={agregarFolio}>
            <input className="input" inputMode="numeric" placeholder="Folio" value={nuevoFolio} onChange={(e) => setNuevoFolio(e.target.value)} aria-label="Folio para agregar" />
            <button type="submit" className="btn btn--secondary btn--small" disabled={folioValido(nuevoFolio) == null}>
              + Agregar folio
            </button>
            {titulo && (
              <button type="button" className="btn btn--ghost btn--small" aria-pressed={verTodas} onClick={() => setVerTodas((v) => !v)}>
                {verTodas ? 'Ver solo la propuesta' : `Ver todas las de ${titulo}`}
              </button>
            )}
          </form>
          {errorFolio && <p className="form-error">{errorFolio}</p>}
        </section>
      )}

      <PasoLote piezas={piezas} setPiezas={setPiezas} operadoras={operadoras} setOperadoras={setOperadoras} />
      <Resultado titulo={titulo} r={r} vacio={propuesta ? 'No hay operaciones marcadas.' : 'Sube fotos de la prenda para ver sus operaciones.'} />

      {listaParaGuardar && (
        <GuardarCotizacion
          key={vuelta}
          placeholder={titulo ? `Ej. ${titulo} Colegio Americano` : 'Ej. Camisa Colegio Americano'}
          guardar={(extra) => guardarCotizacionHoja({ ...extra, folios: seleccionadas.map((o) => o.folio), piezas, operadoras })}
          onGuardada={onGuardada}
        />
      )}
    </div>
  )
}
