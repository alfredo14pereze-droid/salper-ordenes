// Arma las secciones (utils/reporte.js) de cada pantalla de estadísticas a
// partir de lo YA calculado: aquí no se calcula ninguna estadística. Las
// gráficas salen como su tabla de datos. Cada función regresa
// { idSeccion: [secciones] }, con las mismas llaves que sus desplegables.

const numero = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const redondo = (v, d = 1) => (v === null || v === undefined ? null : Math.round(Number(v) * 10 ** d) / 10 ** d)
const porcentaje = (p) => (p === null || p === undefined ? null : Math.round(p * 100))
// Mediodía: 'YYYY-MM-DD' a secas es medianoche UTC, el día anterior en Torreón.
export const fechaDia = (s) => (s ? new Date(`${String(s).slice(0, 10)}T12:00:00`) : null)

// Junta todas las secciones en el orden de la pantalla ("Descargar todo").
export const todasLasSecciones = (porId, orden) => orden.flatMap((s) => porId[s.id] || [])

const filaKpi = (dato, valor, nota = '') => [dato, valor, nota]
const tablaKpis = (titulo, filas) => ({ titulo, columnas: ['Dato', 'Valor', 'Nota'], filas })

// --- Estadísticas (órdenes) ---

export function seccionesOrdenes(stats, { etiquetaTipo = (k) => k, diasAtraso = () => null, hints = {} } = {}) {
  return {
    resumen: [tablaKpis('Resumen', [
      filaKpi('Órdenes entregadas', stats.totalCompleted, 'con datos suficientes para medir'),
      filaKpi('Entregadas a tiempo (%)', stats.onTimePct, hints.aTiempo),
      filaKpi('Tiempo promedio de producción (días)', stats.avgProductionDays, 'desde que se crea hasta que se completa'),
      filaKpi('Estimado vs. real (días)', stats.avgOverrunDays, hints.estimado),
      filaKpi('Atrasadas ahora mismo', stats.overdueOrders.length, `de ${stats.activeCount} órdenes activas`),
    ])],
    etapas: [{
      titulo: 'Tiempo promedio por etapa',
      columnas: ['Etapa', 'Promedio días'],
      filas: stats.maxStageAvgDays === 0 ? [] : stats.stageBreakdown.map((s) => [s.label, s.avgDays]),
    }],
    tipos: [{
      titulo: 'Desglose por tipo de orden',
      columnas: ['Tipo', 'Entregadas', '% a tiempo', 'Promedio días'],
      filas: stats.typeBreakdown.map((t) => [etiquetaTipo(t.key), t.count, t.onTimePct, t.avgDays]),
    }],
    tendencia: [{
      titulo: 'Tendencia mensual',
      columnas: ['Mes', 'Entregadas', '% a tiempo'],
      filas: stats.monthlyTrend.map((m) => [m.label, m.count, m.onTimePct]),
    }],
    atrasadas: [{
      titulo: 'Órdenes atrasadas',
      columnas: ['Folio', 'Cliente', 'Tipo', 'Entrega', 'Días de atraso'],
      filas: stats.overdueOrders.map((o) => [
        o.order_number, o.client_name, etiquetaTipo(o.order_type_key), fechaDia(o.requested_delivery_date), diasAtraso(o),
      ]),
    }],
  }
}

// --- Estadísticas de producción ---

export function seccionesProduccion({ sel, anterior, rango, detalle, info, conDestacados, textos }) {
  const { estado, origen, mejoraVs, base } = textos
  const semana = (r) => [fechaDia(r.fecha_inicio), fechaDia(r.fecha_fin)]
  const preliminar = (r) => (r.premios_origen === 'preliminar' ? 'Sí' : '')
  const operaciones = (criterio) => detalle.ops.filter((o) => o.criterio === criterio)
    .map((o) => [o.pos, o.folio, o.prenda, o.operacion, numero(o.piezas), numero(o.valor)])
  const colsOperacion = ['#', 'Folio', 'Prenda', 'Operación', 'Piezas', 'Valor ($)']
  const dest = conDestacados ? detalle.dest : null
  const hayDetalle = detalle.prendas.length > 0

  return {
    kpis: [tablaKpis('Resumen de la semana', !sel ? [] : [
      filaKpi('Semana: del', fechaDia(sel.fecha_inicio)),
      filaKpi('Semana: al', fechaDia(sel.fecha_fin)),
      filaKpi('Estado', estado(sel.estado), sel.importada ? 'importada del Excel' : ''),
      filaKpi('Valor generado total ($)', numero(sel.valor_total)),
      filaKpi('Vs. semana anterior (%)', redondo(sel.vs_anterior_pct), anterior ? `Semana anterior ($): ${numero(anterior.valor_total)}` : 'Sin semana anterior'),
      filaKpi('Vs. promedio de 4 semanas (%)', redondo(sel.vs_prom4_pct), 'contra las 4 semanas previas'),
      filaKpi('Total de premios ($)', numero(sel.premios_total), sel.premios_total == null ? 'Sin producción en esta semana' : origen(sel.premios_origen)),
      filaKpi('Premios / valor generado (%)', redondo(sel.premios_pct)),
      filaKpi('Con primer nivel de bono meta', numero(sel.con_meta),
        `de ${sel.participantes} participantes${info?.primer_nivel_meta != null ? `; meta: ${info.primer_nivel_meta} o más` : ''}`),
    ])],
    tendencia: [{
      titulo: 'Tendencia semanal',
      columnas: ['Del', 'Al', 'Valor generado ($)', 'Premios ($)', 'Preliminar'],
      filas: rango.map((r) => [...semana(r), numero(r.valor_total), numero(r.premios_total), preliminar(r)]),
    }],
    premios: [{
      titulo: 'Premios como % del valor',
      columnas: ['Del', 'Al', 'Premios / valor (%)', 'Preliminar'],
      filas: rango.every((r) => r.premios_pct == null) ? [] : rango.map((r) => [...semana(r), redondo(r.premios_pct), preliminar(r)]),
    }],
    niveles: [{
      titulo: 'Distribución por nivel',
      columnas: ['Desde ($)', 'Bono ($)', 'Participantes'],
      filas: detalle.dist.every((d) => d.cantidad === 0) ? []
        : detalle.dist.map((d) => (d.desde == null ? ['Sin bono meta', null, d.cantidad] : [numero(d.desde), numero(d.bono), d.cantidad])),
    }],
    destacados: !dest ? [] : [
      { titulo: 'Top 5 por valor generado', columnas: ['Operadora', 'Valor ($)'], filas: dest.top_valor.map((t) => [t.nombre, numero(t.valor)]) },
      { titulo: 'Top 5 por % de mejora', columnas: ['Operadora', 'Mejora (%)', 'Base ($)', 'Comparado'],
        filas: dest.top_mejora.map((t) => [t.nombre, redondo(t.mejora_pct), base(t), mejoraVs(t)]) },
      { titulo: 'Abajo de su promedio', columnas: ['Operadora', 'Semanas seguidas', 'Valor ($)', 'Su promedio ($)'],
        filas: dest.rachas.map((t) => [t.nombre, t.semanas, numero(t.valor), numero(t.promedio)]) },
    ],
    prendas: [{ titulo: 'Valor generado por prenda', columnas: ['Prenda', 'Valor ($)'], filas: detalle.prendas.map((p) => [p.prenda, numero(p.valor)]) }],
    operaciones: [
      { titulo: 'Top 10 operaciones por piezas', columnas: colsOperacion, filas: operaciones('piezas') },
      { titulo: 'Top 10 operaciones por valor', columnas: colsOperacion, filas: operaciones('valor') },
    ],
    dias: [{
      titulo: 'Producción por día',
      columnas: ['Día', 'Valor promedio ($)', 'Piezas promedio'],
      filas: hayDetalle ? detalle.dias.map((d) => [d.dia, redondo(d.valor_prom, 2), redondo(d.piezas_prom)]) : [],
    }],
  }
}

// --- Tiempos reales por etapa (minutos hábiles, como número) ---

export function seccionesTiempos({ porEtapa, porOperario, filas, etapa, operario, motivo }) {
  const columnas = (primera) => [primera, 'Terminadas', 'Con tiempo', 'Promedio (min)', 'Mediana (min)', 'Más rápida (min)', 'Más lenta (min)', 'Min por pieza']
  const resumen = (f) => [f.terminadas, f.medidas, redondo(f.promedio, 0), redondo(f.mediana, 0), redondo(f.minimo, 0), redondo(f.maximo, 0), redondo(f.minutosPorPieza, 2)]
  return {
    etapa: [{ titulo: 'Tiempos por etapa', columnas: columnas('Etapa'), filas: porEtapa.map((f) => [etapa(f.clave), ...resumen(f)]) }],
    operario: [{ titulo: 'Tiempos por operario', columnas: columnas('Operario'), filas: porOperario.map((f) => [operario(f.clave), ...resumen(f)]) }],
    detalle: [{
      titulo: 'Detalle de tiempos',
      columnas: ['Folio', 'Cliente', 'Etapa', 'Operario', 'Inicio', 'Fin', 'Minutos hábiles', 'Piezas', 'Min por pieza', 'Sin medir'],
      filas: filas.map((f) => [
        f.folio, f.cliente, etapa(f.etapa), operario(f.operarioId), f.inicioTexto, f.finTexto,
        redondo(f.minutos, 0), f.piezas || null,
        f.minutos != null && f.piezas ? redondo(f.minutos / f.piezas, 2) : null, f.motivo ? motivo(f.motivo) : '',
      ]),
    }],
  }
}

// --- CRM ---

export function seccionesCrm(st, nombreUsuario) {
  return {
    cifras: [tablaKpis('Cifras', [
      filaKpi('En proceso ($)', st.enProceso, `${st.abiertos} prospectos abiertos, monto cotizado`),
      filaKpi('Ganado ($)', st.ganadoMonto, `${st.ganados} ganados, monto vendido`),
      filaKpi('Sin seguimiento', st.sinSeguimiento, `${st.vencidos} seguimientos vencidos`),
      filaKpi('Tasa de cierre (%)', porcentaje(st.tasaCierre), `${st.ganados} ganados de ${st.ganados + st.perdidos} cerrados`),
      filaKpi('Ganados de cotizados (%)', porcentaje(st.tasaGanadosCotizados), `de ${st.cotizados} cotizados`),
      filaKpi('Ganados de contactados (%)', porcentaje(st.tasaGanadosContactados), `de ${st.contestaron} que contestaron`),
      filaKpi('Tasa de respuesta (%)', porcentaje(st.tasaRespuesta), `${st.contestaron} de ${st.total} contestaron`),
    ])],
    embudo: [{
      titulo: 'Embudo', columnas: ['Estatus', 'Prospectos', 'Monto ($)'],
      filas: st.total === 0 ? [] : st.embudo.map((e) => [e.label, e.n, e.monto]),
    }],
    semanas: [{ titulo: 'Contactos por semana', columnas: ['Semana del', 'Contactos'], filas: st.semanas.map((s) => [fechaDia(s.lunes), s.n]) }],
    personas: [{
      titulo: 'Contactos por persona', columnas: ['Persona', 'Contactos'],
      filas: st.porUsuario.map((u) => [u.id ? nombreUsuario(u.id) : 'Sin registrar quién', u.n]),
    }],
    motivos: [{ titulo: 'Por qué se pierden', columnas: ['Motivo', 'Prospectos'], filas: st.motivos.map((m) => [m.motivo, m.n]) }],
  }
}
