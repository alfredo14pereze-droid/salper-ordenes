import { palabras, normalizar } from './inventarioBusqueda.js'

// Buscador de los catálogos (clientes, telas, productos): sin mayúsculas ni
// acentos, y cada palabra escrita tiene que aparecer en alguno de los campos
// ("pol azul" encuentra "Polo Azul Marino"). Vacío = todo coincide.
export function coincideNombre(texto, ...campos) {
  const buscadas = palabras(texto)
  if (buscadas.length === 0) return true
  const donde = campos.map(normalizar).join(' ')
  return buscadas.every((p) => donde.includes(p))
}

// Como coincideNombre, y además el folio escrito pegado o con otro separador
// ("esc018" o "ESC 018" encuentran ESC-018). `folios` son los campos donde se
// ignoran guiones y espacios.
export function coincideFolio(texto, folios, ...campos) {
  if (coincideNombre(texto, ...folios, ...campos)) return true
  const pegado = palabras(texto).join('')
  return pegado !== '' && folios.some((f) => palabras(f).join('').includes(pegado))
}
