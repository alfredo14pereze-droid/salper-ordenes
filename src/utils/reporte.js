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

export const reporteVacio = (reporte) => seccionesDeReporte(reporte).every((s) => !s.filas?.length)

// Una hoja por sección. Los filtros (subtitulo) van en una hoja "Filtros" al
// final: así la fila 1 de cada hoja sigue siendo el encabezado de su tabla.
export function hojasDeReporte(reporte) {
  const hojas = seccionesDeReporte(reporte)
    .map((s) => ({ nombre: s.titulo, columnas: s.columnas, filas: s.filas || [], anchos: s.anchos }))
  if (reporte?.subtitulo) {
    hojas.push({
      nombre: 'Filtros',
      columnas: ['Reporte', 'Filtros', 'Generado'],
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
