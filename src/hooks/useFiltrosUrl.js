import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { escribirFiltros, leerFiltros } from '../utils/filtrosUrl'

const ESPERA = 250

// Filtros de una pantalla guardados en la URL (?q=domus&tipo=escolar): siguen
// ahí al regresar con "atrás" o recargar, y se pueden compartir por link.
//   const filtros = useFiltrosUrl(['q', 'tipo', 'desde', 'hasta'])
//   filtros.valores.q · filtros.poner({ tipo: 'escolar' }) · filtros.limpiar()
//
// La pantalla responde al momento y la URL se escribe un poco después: Safari
// truena si se cambia la URL más de 100 veces en 30 segundos (una por tecla).
// Siempre reemplaza la entrada del historial: "atrás" sale de la pantalla, no
// va borrando letra por letra.
export function useFiltrosUrl(nombres) {
  const [params, setParams] = useSearchParams()
  const lista = nombres.join(',')
  const [valores, setValores] = useState(() => leerFiltros(params.toString(), nombres))
  const pendientes = useRef(null)
  const reloj = useRef(null)
  const setParamsRef = useRef(setParams)
  setParamsRef.current = setParams

  // La URL cambió por fuera (atrás, una liga): manda la URL, salvo que haya
  // algo recién escrito que todavía no llega a ella.
  const query = params.toString()
  useEffect(() => {
    if (pendientes.current) return
    const deUrl = leerFiltros(query, lista.split(','))
    setValores((v) => (lista.split(',').every((n) => v[n] === deUrl[n]) ? v : deUrl))
  }, [query, lista])

  // Al salir de la pantalla se cancela: si no, escribiría en la URL de la siguiente.
  useEffect(() => () => clearTimeout(reloj.current), [])

  const poner = useCallback((cambios) => {
    const limpios = Object.fromEntries(Object.entries(cambios)
      .map(([n, v]) => [n, v === true ? '1' : v === false || v == null ? '' : String(v)]))
    setValores((v) => ({ ...v, ...limpios }))
    pendientes.current = { ...pendientes.current, ...limpios }
    clearTimeout(reloj.current)
    reloj.current = setTimeout(() => {
      const porEscribir = pendientes.current
      pendientes.current = null
      // Se parte de la URL real de este momento para no pisar otros parámetros.
      setParamsRef.current(escribirFiltros(window.location.search, porEscribir), { replace: true, preventScrollReset: true })
    }, ESPERA)
  }, [])

  const limpiar = useCallback(
    () => poner(Object.fromEntries(lista.split(',').map((n) => [n, '']))),
    [poner, lista]
  )

  return { valores, poner, limpiar, hayActivos: nombres.some((n) => valores[n]) }
}
