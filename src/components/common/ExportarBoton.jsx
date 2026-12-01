import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PdfPreviewModal from '../pdf/PdfPreviewModal'
import { buildReportePdfBlob } from '../../utils/generateReportePdf'
import { descargarXlsx } from '../../utils/xlsxEscritor'
import { nombreConFecha, reporteVacio } from '../../utils/reporte'

const SIN_DATOS = 'No hay datos para exportar'

// Botón "Descargar ▾" con Excel y PDF (el PDF pasa primero por la vista previa).
//   obtenerReporte: () => reporte (utils/reporte.js), o una promesa. Se llama
//     al tocar el botón, nunca en cada render. Debe traer LO QUE SE VE: con
//     los filtros activos aplicados y escritos en `subtitulo`.
//   nombreArchivo: sin extensión ni fecha.
//   vacio: si la pantalla ya sabe que no hay filas, el botón sale apagado. Si
//     no lo manda, se revisa el reporte al elegir y se apaga hasta que cambie.
//   cargando: los datos todavía no llegan; apagado para no exportar los de antes.
//   soloExcel: para lo que ya tiene su propio PDF con diseño.
export default function ExportarBoton({ obtenerReporte, nombreArchivo, compacto = false, vacio = false, cargando = false, soloExcel = false, etiqueta = 'Descargar' }) {
  const [abierto, setAbierto] = useState(false)
  const [armando, setArmando] = useState(false)
  const [error, setError] = useState('')
  const [vacioPara, setVacioPara] = useState(null) // el obtenerReporte que salió vacío
  const [vistaPrevia, setVistaPrevia] = useState(null)
  const raiz = useRef(null)
  const boton = useRef(null)

  const sinDatos = vacio || vacioPara === obtenerReporte
  const desactivado = armando || cargando || sinDatos

  useEffect(() => {
    if (!abierto) return undefined
    const fuera = (e) => { if (!raiz.current?.contains(e.target)) setAbierto(false) }
    const tecla = (e) => {
      if (e.key !== 'Escape') return
      setAbierto(false)
      boton.current?.focus()
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  async function exportar(formato) {
    setAbierto(false)
    setError('')
    setArmando(true)
    try {
      // Deja que se pinte "Armando…" antes de ponerse a trabajar.
      await new Promise((r) => setTimeout(r, 0))
      const reporte = await obtenerReporte()
      if (reporteVacio(reporte)) {
        setVacioPara(() => obtenerReporte)
        setError(SIN_DATOS)
        return
      }
      const archivo = nombreConFecha(nombreArchivo)
      if (formato === 'excel') descargarXlsx(reporte, archivo)
      else setVistaPrevia({ blob: await buildReportePdfBlob(reporte), fileName: `${archivo}.pdf` })
    } catch (e) {
      console.error('No se pudo armar el archivo', e)
      setError(`No se pudo armar el archivo: ${e?.message || 'error desconocido'}`)
    } finally {
      setArmando(false)
    }
  }

  return (
    <span className={`exportar${compacto ? ' exportar--compacto' : ''}`} ref={raiz}>
      <span title={cargando ? 'Cargando datos…' : sinDatos ? SIN_DATOS : undefined}>
        <button
          ref={boton}
          type="button"
          className={`btn btn--secondary${compacto ? ' btn--small' : ''} exportar__boton`}
          disabled={desactivado}
          aria-expanded={soloExcel ? undefined : abierto}
          onClick={() => (soloExcel ? exportar('excel') : setAbierto((v) => !v))}
        >
          {armando ? 'Armando…' : soloExcel ? 'Descargar Excel' : `${etiqueta} ▾`}
        </button>
      </span>
      {abierto && (
        <span className="exportar__menu">
          <button type="button" className="exportar__opcion" onClick={() => exportar('excel')}>Excel</button>
          <button type="button" className="exportar__opcion" onClick={() => exportar('pdf')}>PDF</button>
        </span>
      )}
      {error && (error !== SIN_DATOS || sinDatos) && <span className="exportar__error" role="alert">{error}</span>}
      {vistaPrevia && createPortal(
        <div className="design-root exportar__portal">
          <PdfPreviewModal {...vistaPrevia} onClose={() => setVistaPrevia(null)} />
        </div>,
        document.body
      )}
    </span>
  )
}
