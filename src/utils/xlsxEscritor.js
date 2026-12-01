// Escritor de .xlsx sin dependencias (la pareja de xlsxLector.js). Un .xlsx es
// un ZIP con XML: aquí el ZIP va sin comprimir (método 0, "store") con su
// CRC32, así no depende de CompressionStream.
//
// Recibe { hojas: [{ nombre, columnas: [string], filas: [[celda]], anchos? }] }.
//   - Number → número de Excel (se puede sumar). NaN/Infinity → celda vacía.
//   - Date → texto dd/mm/aaaa.
//   - Lo demás → texto. Siempre texto literal: nunca se escribe como fórmula,
//     aunque empiece con "=" (lo capturado por usuarios no puede ejecutarse).

import { hojasDeReporte } from './reporte.js'

const te = new TextEncoder()

const TABLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const FECHA_DOS = (1 << 5) | 1 // 1-ene-1980: el ZIP exige una fecha válida
const BANDERA_UTF8 = 0x0800

// archivos: [[ruta, texto]] → Uint8Array con el ZIP completo.
function zipSinComprimir(archivos) {
  const locales = []
  const central = []
  let offset = 0
  for (const [ruta, texto] of archivos) {
    const nombre = te.encode(ruta)
    const datos = te.encode(texto)
    const crc = crc32(datos)

    const local = new Uint8Array(30 + nombre.length)
    const l = new DataView(local.buffer)
    l.setUint32(0, 0x04034b50, true)
    l.setUint16(4, 20, true)
    l.setUint16(6, BANDERA_UTF8, true)
    l.setUint16(12, FECHA_DOS, true)
    l.setUint32(14, crc, true)
    l.setUint32(18, datos.length, true)
    l.setUint32(22, datos.length, true)
    l.setUint16(26, nombre.length, true)
    local.set(nombre, 30)

    const dir = new Uint8Array(46 + nombre.length)
    const d = new DataView(dir.buffer)
    d.setUint32(0, 0x02014b50, true)
    d.setUint16(4, 20, true)
    d.setUint16(6, 20, true)
    d.setUint16(8, BANDERA_UTF8, true)
    d.setUint16(14, FECHA_DOS, true)
    d.setUint32(16, crc, true)
    d.setUint32(20, datos.length, true)
    d.setUint32(24, datos.length, true)
    d.setUint16(28, nombre.length, true)
    d.setUint32(42, offset, true)
    dir.set(nombre, 46)

    locales.push(local, datos)
    central.push(dir)
    offset += local.length + datos.length
  }
  const largoCentral = central.reduce((t, x) => t + x.length, 0)
  const fin = new Uint8Array(22)
  const f = new DataView(fin.buffer)
  f.setUint32(0, 0x06054b50, true)
  f.setUint16(8, archivos.length, true)
  f.setUint16(10, archivos.length, true)
  f.setUint32(12, largoCentral, true)
  f.setUint32(16, offset, true)

  const out = new Uint8Array(offset + largoCentral + fin.length)
  let p = 0
  for (const parte of [...locales, ...central, fin]) {
    out.set(parte, p)
    p += parte.length
  }
  return out
}

// Escapa XML y quita lo que XML 1.0 no acepta (caracteres de control y medios
// emojis): uno solo haría que Excel dijera que el archivo está dañado.
const escapar = (s) => String(s)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
  // (sin "lookbehind": en iOS anterior a 16.4 es error de sintaxis y no abriría la app)
  .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (m) => (m.length === 2 ? m : ''))
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function letraColumna(i) {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

export function fechaTexto(d) {
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

const MAX_TEXTO = 32767 // tope de Excel por celda

function valorCelda(v) {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (v instanceof Date) return fechaTexto(v)
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  return String(v).slice(0, MAX_TEXTO)
}

// Estilos (cellXfs de styles.xml): 0 normal, 1 encabezado.
function celdaXml(valor, fila, col, estilo) {
  const v = valorCelda(valor)
  if (v === null || v === '') return ''
  const ref = `${letraColumna(col)}${fila}`
  const s = estilo ? ` s="${estilo}"` : ''
  if (typeof v === 'number') return `<c r="${ref}"${s}><v>${v}</v></c>`
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`
}

// Máx. 31 caracteres, sin []:*?/\ ni apóstrofo en las orillas, sin repetir (sin importar mayúsculas).
export function nombresDeHojas(nombres) {
  const usados = new Set()
  return nombres.map((n, i) => {
    const limpio = String(n ?? '')
      .replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31)
      .replace(/^'+|'+$/g, '').trim()
    const base = limpio || `Hoja ${i + 1}`
    let nombre = base
    for (let k = 2; usados.has(nombre.toLowerCase()); k++) {
      const sufijo = ` (${k})`
      nombre = base.slice(0, 31 - sufijo.length).trimEnd() + sufijo
    }
    usados.add(nombre.toLowerCase())
    return nombre
  })
}

function anchosAutomaticos(columnas, filas, anchos) {
  const total = filas.reduce((m, f) => Math.max(m, f.length), columnas.length)
  return Array.from({ length: total }, (_, c) => {
    if (anchos?.[c] > 0) return Math.min(255, anchos[c])
    let largo = String(columnas[c] ?? '').length
    for (const f of filas) {
      const v = valorCelda(f[c])
      if (v !== null) largo = Math.max(largo, String(v).length)
    }
    return Math.min(50, Math.max(8, largo + 2))
  })
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006'
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

function hojaXml({ columnas = [], filas = [], anchos }) {
  const cols = anchosAutomaticos(columnas, filas, anchos)
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
  const renglones = [columnas, ...filas]
    .map((f, i) => `<row r="${i + 1}">${Array.from(f, (v, c) => celdaXml(v, i + 1, c, i === 0 ? 1 : 0)).join('')}</row>`)
    .join('')
  return `${XML}<worksheet xmlns="${NS}">`
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${renglones}</sheetData></worksheet>`
}

const ESTILOS = `${XML}<styleSheet xmlns="${NS}">`
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

// Regresa los bytes del .xlsx (Uint8Array).
export function escribirXlsx({ hojas = [] }) {
  const lista = hojas.length ? hojas : [{ nombre: 'Hoja 1', columnas: [], filas: [] }]
  const nombres = nombresDeHojas(lista.map((h) => h.nombre))
  const n = lista.map((_, i) => i + 1)
  return zipSinComprimir([
    ['[Content_Types].xml', `${XML}<Types xmlns="${NS_PKG}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/>`
      + `<Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/>`
      + n.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${MIME}.worksheet+xml"/>`).join('')
      + '</Types>'],
    ['_rels/.rels', `${XML}<Relationships xmlns="${NS_PKG}/relationships"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}" xmlns:r="${NS_R}"><sheets>`
      + n.map((i) => `<sheet name="${escapar(nombres[i - 1])}" sheetId="${i}" r:id="rId${i}"/>`).join('')
      + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS_PKG}/relationships">`
      + n.map((i) => `<Relationship Id="rId${i}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')
      + `<Relationship Id="rId${n.length + 1}" Type="${NS_R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', ESTILOS],
    ...lista.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)]),
  ])
}

// Arma el libro a partir de un reporte (utils/reporte.js) o de { hojas } y lo descarga.
export function descargarXlsx(reporte, nombreArchivo) {
  const bytes = escribirXlsx(reporte.hojas ? reporte : { hojas: hojasDeReporte(reporte) })
  const url = URL.createObjectURL(new Blob([bytes], { type: `${MIME}.sheet` }))
  const a = document.createElement('a')
  a.href = url
  a.download = /\.xlsx$/i.test(nombreArchivo) ? nombreArchivo : `${nombreArchivo}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Safari (iPhone) cancela la descarga si la liga se borra de inmediato.
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
