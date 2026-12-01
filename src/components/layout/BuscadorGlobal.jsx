import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { BASE_SISTEMA } from '../../lib/rutas'
import { cargarBuscadorGlobal } from '../../services/buscadorGlobalService'
import { ESTADOS } from '../../services/pendientesService'
import { buscarEnTodo, MIN_LETRAS } from '../../utils/buscadorGlobal'
import { getStatusLabel } from '../../utils/status'

const VIGENCIA = 60000 // después de un minuto se vuelve a leer
const NOMBRES = { ordenes: 'órdenes', colegio: 'pedidos colegio', pendientes: 'pendientes' }
const estadoPendiente = (k) => ESTADOS[k]?.label || k

const escribiendo = (el) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
const hayVentanaAbierta = () => Boolean(document.querySelector('[aria-modal="true"], .mt-modal, .pdf-preview'))

// Buscador del encabezado: órdenes, pedidos colegio y pendientes por folio o
// cliente. Atajos: "/" (si no se está escribiendo) y Ctrl+K / ⌘K.
// `grupos`: los que el rol puede ver; los demás ni siquiera se consultan.
// Móntalo con key={role}: al cambiar de rol no debe quedar nada del anterior.
export default function BuscadorGlobal({ grupos }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const [cargado, setCargado] = useState(null) // { datos, fallaron }
  const pedido = useRef({ en: 0, promesa: null })
  const montado = useRef(true)
  const raiz = useRef(null)
  const campo = useRef(null)
  const idLista = useId()

  useEffect(() => {
    montado.current = true
    return () => { montado.current = false }
  }, [])

  function cargar() {
    const p = pedido.current
    if (p.promesa || Date.now() - p.en < VIGENCIA) return
    p.promesa = cargarBuscadorGlobal(grupos).then((r) => {
      // Si algo falló se reintenta, pero no en cada tecla: a los 5 segundos.
      pedido.current = { en: Date.now() - (r.fallaron.length ? VIGENCIA - 5000 : 0), promesa: null }
      if (montado.current) setCargado(r)
    })
  }

  useEffect(() => {
    function alTeclear(e) {
      const atajoK = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k'
      const diagonal = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendo(e.target)
      if ((!atajoK && !diagonal) || e.defaultPrevented || hayVentanaAbierta()) return
      e.preventDefault()
      campo.current?.focus()
      campo.current?.select()
    }
    function fuera(e) {
      if (!raiz.current?.contains(e.target)) setAbierto(false)
    }
    document.addEventListener('keydown', alTeclear)
    document.addEventListener('pointerdown', fuera)
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.removeEventListener('pointerdown', fuera)
    }
  }, [])

  useEffect(() => setAbierto(false), [pathname])

  const resultados = useMemo(
    () => (cargado ? buscarEnTodo(texto, cargado.datos, { estadoOrden: getStatusLabel, estadoPendiente }) : []),
    [texto, cargado]
  )
  const planos = resultados.flatMap((g) => g.resultados)
  const suficiente = texto.trim().length >= MIN_LETRAS
  const mostrar = abierto && suficiente
  const elegido = planos[Math.min(activo, planos.length - 1)]
  const idOpcion = (clave) => `${idLista}-${clave}`

  useEffect(() => setActivo(0), [texto])
  useEffect(() => {
    if (mostrar && elegido) document.getElementById(idOpcion(elegido.clave))?.scrollIntoView({ block: 'nearest' })
  })

  function abrir(r) {
    setAbierto(false)
    setTexto('')
    campo.current?.blur()
    navigate(r.a)
  }

  function alPresionar(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      setAbierto(false)
      campo.current?.blur()
    } else if (mostrar && planos.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setActivo((i) => (Math.min(i, planos.length - 1) + (e.key === 'ArrowDown' ? 1 : planos.length - 1)) % planos.length)
    } else if (mostrar && elegido && e.key === 'Enter') {
      e.preventDefault()
      abrir(elegido)
    }
  }

  return (
    <div className="buscador-global" ref={raiz}>
      <input
        ref={campo}
        type="search"
        className="input buscador-global__campo"
        placeholder="Buscar folio o cliente…"
        value={texto}
        autoComplete="off"
        role="combobox"
        aria-label="Buscar folio o cliente en todo el sistema"
        aria-expanded={mostrar}
        aria-controls={idLista}
        aria-activedescendant={mostrar && elegido ? idOpcion(elegido.clave) : undefined}
        title="Atajo: / o Ctrl+K"
        onFocus={() => { cargar(); setAbierto(true) }}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); cargar() }}
        onKeyDown={alPresionar}
      />
      <kbd className="buscador-global__atajo" aria-hidden="true">/</kbd>
      {mostrar && (
        <div className="buscador-global__panel">
          {!cargado && <p className="buscador-global__aviso">Buscando…</p>}
          {cargado && planos.length === 0 && <p className="buscador-global__aviso">Nada coincide con “{texto.trim()}”.</p>}
          {cargado?.fallaron.length > 0 && (
            <p className="buscador-global__aviso buscador-global__aviso--error" role="alert">
              No se pudo buscar en {cargado.fallaron.map((g) => NOMBRES[g]).join(' ni en ')}.
            </p>
          )}
          <div id={idLista} role="listbox" aria-label="Resultados">
            {resultados.map((g) => (
              <div key={g.id} role="group" aria-label={g.titulo}>
                <div className="buscador-global__grupo">{g.titulo} <span>{g.total}</span></div>
                {g.resultados.map((r) => (
                  <a
                    key={r.clave}
                    id={idOpcion(r.clave)}
                    role="option"
                    aria-selected={r === elegido}
                    href={`${BASE_SISTEMA}${r.a}`}
                    tabIndex={-1}
                    className={'buscador-global__opcion' + (r === elegido ? ' buscador-global__opcion--activa' : '')}
                    onPointerMove={() => setActivo(planos.indexOf(r))}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return // abrir en otra pestaña
                      e.preventDefault()
                      abrir(r)
                    }}
                  >
                    <strong>{r.folio}</strong>
                    <span className="buscador-global__cliente">{r.cliente}</span>
                    {r.detalle && <small>{r.detalle}</small>}
                  </a>
                ))}
                {g.total > g.resultados.length && (
                  <p className="buscador-global__aviso">Hay {g.total - g.resultados.length} más: escribe algo más para acotar.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
