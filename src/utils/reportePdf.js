import { fechaTexto } from './xlsxEscritor.js'

// Ayudas puras del PDF genérico de reportes (components/pdf/ReporteTablaPdf.jsx).

// Helvetica (la letra de los PDFs) solo tiene los caracteres de Windows-1252:
// lo demás (−, ✓, →, emojis) sale encimado o como otro símbolo.
const EQUIVALENTES = { '−': '-', '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '✓': 'Sí', '✔': 'Sí', '✗': 'No', '✕': 'No', ' ': ' ', ' ': ' ', ' ': ' ' }
const EXTRA_1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'

export function textoPdf(v) {
  return Array.from(String(v ?? '').normalize('NFC'), (c) => {
    if (EQUIVALENTES[c] !== undefined) return EQUIVALENTES[c]
    const n = c.codePointAt(0)
    if (c === '\n' || (n >= 32 && n <= 126) || (n >= 161 && n <= 255) || EXTRA_1252.includes(c)) return c
    return ''
  }).join('')
}

export function celdaPdf(v) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') return Number.isFinite(v) ? textoPdf(v.toLocaleString('es-MX', { maximumFractionDigits: 2 })) : '—'
  if (v instanceof Date) return fechaTexto(v) || '—'
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  return textoPdf(v)
}

// Una columna es numérica (se alinea a la derecha) si todo lo que trae son números.
export function columnasNumericas(columnas, filas) {
  return columnas.map((_, j) => {
    let hay = false
    for (const f of filas) {
      const v = f[j]
      if (v === null || v === undefined || v === '') continue
      if (typeof v !== 'number') return false
      hay = true
    }
    return hay
  })
}

// Ancho de cada columna en %, según lo más largo que trae (entre 6 y 34 letras).
export function anchosPdf(columnas, filas) {
  const pesos = columnas.map((c, j) => {
    const largo = filas.reduce((m, f) => Math.max(m, celdaPdf(f[j]).length), String(c ?? '').length)
    return Math.min(34, Math.max(6, largo))
  })
  const total = pesos.reduce((t, p) => t + p, 0)
  return pesos.map((p) => `${(p / total) * 100}%`)
}

// Reparte las secciones en tramos de máximo `max` filas; cada tramo es su
// propia <Page> (que se parte en las hojas que haga falta). El tiempo de
// @react-pdf crece al cuadrado con las filas de una misma <Page>: 2,000 filas
// juntas tardaban 20 s con la pantalla congelada. Los anchos y la alineación
// salen de la tabla COMPLETA, para que la continuación quede igual.
export function tramosPdf(secciones, max = 300) {
  const tramos = [[]]
  let usadas = 0
  for (const sec of secciones) {
    const columnas = sec.columnas || []
    const filas = sec.filas || []
    const formato = { columnas, anchos: anchosPdf(columnas, filas), numericas: columnasNumericas(columnas, filas) }
    let i = 0
    do {
      if (usadas >= max) {
        tramos.push([])
        usadas = 0
      }
      const parte = filas.slice(i, i + max - usadas)
      tramos[tramos.length - 1].push({ ...formato, titulo: i === 0 ? sec.titulo : `${sec.titulo} (continúa)`, filas: parte })
      usadas += parte.length
      i += parte.length
    } while (i < filas.length)
  }
  return tramos
}
