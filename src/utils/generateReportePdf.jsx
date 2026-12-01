import { pdf } from '@react-pdf/renderer'
import ReporteTablaPdf from '../components/pdf/ReporteTablaPdf'

// reporte: ver utils/reporte.js. Siempre se muestra en PdfPreviewModal antes
// de descargarlo (regla de todos los PDFs de la app).
export async function buildReportePdfBlob(reporte) {
  return pdf(<ReporteTablaPdf reporte={reporte} />).toBlob()
}
