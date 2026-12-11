import { useCallback, useEffect, useState } from 'react'

const llave = (pantalla) => `salper:desplegables:${pantalla}`

function leer(pantalla) {
  try {
    const v = JSON.parse(localStorage.getItem(llave(pantalla)) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

export const idSeccion = (pantalla, id) => `desplegable-${pantalla}-${id}`

// Estado de las SeccionDesplegable de una pantalla, recordado en localStorage.
//   secciones: [{ id, titulo }] en orden. La primera abre sola si nadie la ha
//   tocado; las demás arrancan cerradas.
//   opciones.abrirPrimera = false: todas arrancan cerradas (detalle de orden).
export function useDesplegables(pantalla, secciones, { abrirPrimera = true } = {}) {
  const [guardadas, setGuardadas] = useState(() => leer(pantalla))
  const [destino, setDestino] = useState(null)
  const primera = abrirPrimera ? secciones[0]?.id : null

  const abierta = (id) => guardadas[id] ?? id === primera

  const cambiar = useCallback((fn) => {
    setGuardadas((antes) => {
      const nuevas = { ...antes, ...fn(antes) }
      try {
        localStorage.setItem(llave(pantalla), JSON.stringify(nuevas))
      } catch {
        // Sin espacio o modo privado: solo no se recuerda.
      }
      return nuevas
    })
  }, [pantalla])

  const todas = (valor) => cambiar(() => Object.fromEntries(secciones.map((s) => [s.id, valor])))

  // El scroll espera a que la sección ya esté abierta y pintada.
  useEffect(() => {
    if (!destino) return
    const suave = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById(idSeccion(pantalla, destino.id))?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' })
  }, [destino, pantalla])

  return {
    pantalla,
    secciones,
    abierta,
    alternar: (id) => cambiar((antes) => ({ [id]: !(antes[id] ?? id === primera) })),
    abrirTodo: () => todas(true),
    cerrarTodo: () => todas(false),
    irA: (id) => {
      cambiar(() => ({ [id]: true }))
      setDestino({ id }) // objeto nuevo: tocar el mismo chip otra vez vuelve a llevar ahí
    },
  }
}
