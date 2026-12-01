// Formato único de "reporte": de este objeto salen el Excel (xlsxEscritor.js)
// y el PDF genérico (generateReportePdf.jsx).
//
//   { titulo, subtitulo?, generado: Date,
//     kpis?: [{ etiqueta, valor, nota? }],        // tarjetas sueltas
//     secciones: [{ titulo, columnas: [string], filas: [[celda]], anchos? }] }
//
// Las celdas van como Number cuando son números (para sumarlas en Excel), no
// como texto con formato.

const COLUMNAS_KPI = ['Dato', 'Valor', 'Nota']

// Las tarjetas sueltas (kpis) como una sección más, al principio.
export function seccionesDeReporte(reporte) {
  const secciones = reporte?.secciones || []
  const kpis = reporte?.kpis || []
  if (!kpis.length) return secciones
  const conNota = kpis.some((k) => k.nota)
  return [{
    titulo: 'Resumen',
    columnas: conNota ? COLUMNAS_KPI : COLUMNAS_KPI.slice(0, 2),
    filas: kpis.map((k) => (conNota ? [k.etiqueta, k.valor, k.nota || ''] : [k.etiqueta, k.valor])),
  }, ...secciones]
}

// Los kpis no cuentan como datos: "0 órdenes" no es algo que valga la pena descargar.
export const reporteVacio = (reporte) => (reporte?.secciones || []).every((s) => !s.filas?.length)

// Una hoja por sección. Los filtros (subtitulo) van en una hoja "Filtros" al
// final: así la fila 1 de cada hoja sigue siendo el encabezado de su tabla.
export function hojasDeReporte(reporte) {
  const hojas = seccionesDeReporte(reporte)
    .map((s) => ({ nombre: s.titulo, columnas: s.columnas, filas: s.filas || [], anchos: s.anchos }))
  if (reporte?.subtitulo) {
    hojas.push({
      nombre: 'Filtros',
      columnas: ['Reporte', 'Filtros y notas', 'Generado'],
      filas: [[reporte.titulo, reporte.subtitulo, reporte.generado || new Date()]],
    })
  }
  return hojas
}

// "Filtros: Tipo = Escolar · Cliente = Domus". Recibe [[etiqueta, valor]] y
// se salta los vacíos; sin ninguno regresa undefined (no hay subtítulo).
export function textoFiltros(pares) {
  const activos = pares.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
  if (!activos.length) return undefined
  return `Filtros: ${activos.map(([k, v]) => (v === true ? k : `${k} = ${v}`)).join(' · ')}`
}

const aaaammdd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// "Estadísticas" → "Estadísticas_2026-12-01" (sin los caracteres que Windows no acepta).
export function nombreConFecha(nombre, fecha = new Date()) {
  const limpio = String(nombre || 'reporte').replace(/[\\/:*?"<>|]+/g, '-').trim()
  return `${limpio}_${aaaammdd(fecha)}`
}

// "14:05" de un timestamp, para ponerla en su propia columna junto a la fecha.
export function horaTexto(valor) {
  const d = valor ? new Date(valor) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Fecha de calendario ('YYYY-MM-DD') o timestamp → Date en el día correcto de aquí.
// A mediodía: 'YYYY-MM-DD' a secas es medianoche UTC, el día anterior en Torreón.
export function fechaCelda(valor) {
  if (!valor) return null
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T12:00:00` : valor)
  return Number.isNaN(d.getTime()) ? null : d
}

// null/'' se queda vacío: Number(null) sería un 0 que no existe.
export const numeroCelda = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

export const crearReporte = (titulo, secciones, { filtros = [], kpis } = {}) => ({
  titulo, subtitulo: textoFiltros(filtros), generado: new Date(), kpis, secciones,
})

// Supabase corta cada consulta en 1,000 filas sin avisar.
export const TOPE_CONSULTA = 1000
export const avisoTope = (filas) => (filas.length >= TOPE_CONSULTA
  ? `Puede estar incompleto: se llegó al tope de ${TOPE_CONSULTA} renglones por consulta. Acorta las fechas` : '')
