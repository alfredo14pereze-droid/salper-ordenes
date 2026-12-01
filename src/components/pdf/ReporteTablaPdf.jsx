import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import logo from '../../assets/salper-logo.png'
import { seccionesDeReporte } from '../../utils/reporte'
import { celdaPdf, textoPdf, tramosPdf } from '../../utils/reportePdf'

// PDF genérico de un reporte (formato en utils/reporte.js): encabezado SALPER,
// filtros, fecha y las secciones una tras otra, cada una con su tabla. Solo
// para resúmenes sin PDF propio; los que ya tienen su diseño no pasan por aquí.
const INK = '#1a1a1a'
const MUTED = '#6b6558'
const BORDER = '#dcd6c8'

const s = StyleSheet.create({
  page: { backgroundColor: '#fff', color: INK, fontFamily: 'Helvetica', fontSize: 8, paddingTop: 26, paddingBottom: 36, paddingHorizontal: 28 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  logo: { width: 48, height: 48, objectFit: 'contain' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 16, lineHeight: 1.15, marginBottom: 2 },
  sub: { fontSize: 9, color: MUTED, marginTop: 2 },
  seccion: { marginTop: 10 },
  seccionTitulo: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginBottom: 3 },
  thead: { flexDirection: 'row', borderTop: `1pt solid ${INK}`, borderBottom: `1pt solid ${INK}`, backgroundColor: '#f1efe9', paddingVertical: 3, paddingHorizontal: 3 },
  th: { fontFamily: 'Helvetica-Bold', fontSize: 7, paddingRight: 5 },
  tr: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: 3, borderBottom: `0.5pt solid ${BORDER}` },
  td: { paddingRight: 5 },
  num: { textAlign: 'right' },
  vacio: { color: MUTED, paddingVertical: 6 },
  pie: { position: 'absolute', bottom: 14, left: 28, right: 28, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: MUTED },
})

const sinGuion = (palabra) => [palabra]

function Seccion({ seccion }) {
  const { titulo, columnas, filas, anchos, numericas } = seccion
  return (
    <View style={s.seccion}>
      {/* minPresenceAhead: el título nunca se queda solo al pie de una hoja. */}
      <Text style={s.seccionTitulo} minPresenceAhead={50}>{textoPdf(titulo)}</Text>
      {filas.length === 0 ? (
        <Text style={s.vacio}>Sin datos.</Text>
      ) : (
        <>
          <View style={s.thead} fixed>
            {columnas.map((c, j) => (
              <Text key={j} style={[s.th, { width: anchos[j] }, numericas[j] ? s.num : null]} hyphenationCallback={sinGuion}>{textoPdf(c)}</Text>
            ))}
          </View>
          {filas.map((fila, i) => (
            <View key={i} style={s.tr} wrap={false}>
              {columnas.map((_, j) => (
                <Text key={j} style={[s.td, { width: anchos[j] }, numericas[j] ? s.num : null]} hyphenationCallback={sinGuion}>{celdaPdf(fila[j])}</Text>
              ))}
            </View>
          ))}
        </>
      )}
    </View>
  )
}

export default function ReporteTablaPdf({ reporte }) {
  const secciones = seccionesDeReporte(reporte)
  const horizontal = secciones.some((x) => (x.columnas || []).length > 6)
  const generado = (reporte.generado || new Date()).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })
  return (
    <Document title={`SALPER - ${reporte.titulo}`}>
      {tramosPdf(secciones).map((tramo, t) => (
        <Page key={t} size="LETTER" orientation={horizontal ? 'landscape' : 'portrait'} style={s.page}>
          {t === 0 && (
            <View style={s.header}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={s.title}>{textoPdf(reporte.titulo)}</Text>
                {reporte.subtitulo ? <Text style={s.sub}>{textoPdf(reporte.subtitulo)}</Text> : null}
                <Text style={s.sub}>{textoPdf(`Generado el ${generado}`)}</Text>
              </View>
              <Image src={logo} style={s.logo} />
            </View>
          )}
          {tramo.map((x, i) => <Seccion key={i} seccion={x} />)}
          <View style={s.pie} fixed>
            <Text>{textoPdf(`SALPER · ${reporte.titulo}`)}</Text>
            <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
          </View>
        </Page>
      ))}
    </Document>
  )
}
