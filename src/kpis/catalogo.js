import * as c from './calculos.js'

// KPIs — catálogo (Fase 1: producción y Frisa). Cada KPI tiene su fórmula fija
// aquí; los cálculos viven en calculos.js (puros, con pruebas) y los datos se
// leen en datos.js (solo lectura).
//
// calcular(periodo, parametros, ctx) → { valor, detalle }
//   periodo    = resolverPeriodo(...) de periodos.js
//   parametros = p. ej. { etapa: 'costura' } o { operadora_id: '…' }
//   ctx        = crearContexto() de datos.js (opcional: si no se pasa, se crea
//                uno; pasarlo evita releer la base para cada KPI)
// valor null = "Sin datos" (nunca 0).
//
// Para agregar un KPI: una función en calculos.js (+ su prueba en
// kpis.test.js) y una entrada aquí. El `codigo` no se cambia nunca: lo usan
// las asignaciones guardadas en la base.

async function contexto(ctx) {
  if (ctx) return ctx
  const { crearContexto } = await import('./datos.js')
  return crearContexto()
}

// Etapas que se pueden medir (clave de orden_etapas → nombre en pantalla).
export const ETAPAS_KPI = [
  { key: 'corte', label: 'Corte' },
  { key: 'produccion', label: 'Costura' },
  { key: 'bordado', label: 'Bordado' },
  { key: 'impresion', label: 'Impresión de sublimación' },
  { key: 'sublimado', label: 'Sublimado' },
  { key: 'descosido', label: 'Descosido' },
  { key: 'reflejante', label: 'Reflejante' },
  { key: 'impresion_prenda', label: 'Impresión (prenda)' },
  { key: 'terminado', label: 'Terminado' },
]
export const etiquetaEtapa = (k) => ETAPAS_KPI.find((e) => e.key === k)?.label || k

// Acepta 'costura' como sinónimo de la etapa 'produccion'.
const etapaDe = (p) => (p?.etapa === 'costura' ? 'produccion' : p?.etapa)

export const GRUPOS = [
  { key: 'fabrica', label: 'Administración de fábrica' },
  { key: 'etapa', label: 'Por etapa' },
  { key: 'terminado', label: 'Terminado' },
  { key: 'operadoras', label: 'Operadoras' },
  { key: 'captura', label: 'Captura de producción' },
  { key: 'frisa', label: 'Frisa' },
]

export const CATALOGO = [
  {
    codigo: 'ordenes_a_tiempo_pct',
    grupo: 'fabrica',
    nombre: 'Órdenes terminadas a tiempo',
    descripcion:
      'De las órdenes que se terminaron en el periodo (cuando Terminado marca la etapa como lista), qué porcentaje quedó lista el mismo día de entrega o antes.',
    unidad: '%',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: [],
    calcular: async (periodo, _p, ctx) => c.ordenesATiempoPct(await (await contexto(ctx)).ordenes(), periodo),
  },
  {
    codigo: 'ordenes_atrasadas_hoy',
    grupo: 'fabrica',
    nombre: 'Órdenes atrasadas hoy',
    descripcion:
      'Órdenes activas que todavía no están listas para entregar y cuya fecha de entrega ya pasó. Es una foto de hoy: no depende del periodo.',
    unidad: 'órdenes',
    direccion: 'menor_mejor',
    periodo_default: 'actual',
    parametros: [],
    calcular: async (_periodo, _p, ctx) => {
      const x = await contexto(ctx)
      return c.ordenesAtrasadasHoy(await x.ordenes(), x.hoy)
    },
  },
  {
    codigo: 'lead_time_promedio_horas',
    grupo: 'fabrica',
    nombre: 'Tiempo promedio de fabricación',
    descripcion:
      'Horas hábiles (lunes a viernes, 8:00 a 18:00) desde que la orden se confirmó hasta que Terminado la dejó lista, en promedio, de las órdenes terminadas en el periodo.',
    unidad: 'horas',
    direccion: 'menor_mejor',
    periodo_default: 'semanal',
    parametros: [],
    calcular: async (periodo, _p, ctx) => c.leadTimePromedioHoras(await (await contexto(ctx)).ordenes(), periodo),
  },
  {
    codigo: 'etapa_completadas',
    grupo: 'etapa',
    nombre: 'Etapas completadas',
    descripcion: 'Cuántas órdenes terminaron esta etapa en el periodo.',
    unidad: 'órdenes',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: ['etapa'],
    calcular: async (periodo, p, ctx) => c.etapaCompletadas(await (await contexto(ctx)).ordenes(), periodo, etapaDe(p)),
  },
  {
    codigo: 'etapa_horas_promedio',
    grupo: 'etapa',
    nombre: 'Horas promedio por orden en la etapa',
    descripcion:
      'Horas hábiles promedio entre "Iniciar" y "Terminar" (sin contar pausas) de las etapas completadas en el periodo. No cuentan las que se marcaron de corrido (menos de 2 minutos) ni las que no tienen inicio.',
    unidad: 'horas',
    direccion: 'menor_mejor',
    periodo_default: 'semanal',
    parametros: ['etapa'],
    calcular: async (periodo, p, ctx) => c.etapaHorasPromedio(await (await contexto(ctx)).ordenes(), periodo, etapaDe(p)),
  },
  {
    codigo: 'remisiones_exactas_pct',
    grupo: 'terminado',
    nombre: 'Remisiones exactas',
    descripcion:
      'De las órdenes terminadas en el periodo con lo surtido capturado, qué porcentaje salió exacto en todas sus tallas (sin faltantes ni sobrantes). Las que no tienen lo surtido capturado no cuentan.',
    unidad: '%',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: [],
    calcular: async (periodo, _p, ctx) => c.remisionesExactasPct(await (await contexto(ctx)).ordenes(), periodo),
  },
  {
    codigo: 'valor_generado_semana',
    grupo: 'operadoras',
    nombre: 'Valor generado',
    descripcion:
      'Valor generado por la operadora en la semana de producción (miércoles a martes), el mismo número de Premios. En un mes, la suma de las semanas que terminan en ese mes.',
    unidad: '$',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: ['operadora_id'],
    calcular: async (periodo, p, ctx) => {
      const x = await contexto(ctx)
      const prod = await x.produccion()
      const rankings = await x.rankings(c.semanasDelPeriodo(prod.semanas, periodo))
      return c.valorGeneradoSemana({ ...prod, rankings }, periodo, p?.operadora_id)
    },
  },
  {
    codigo: 'mejora_vs_4sem_pct',
    grupo: 'operadoras',
    nombre: 'Mejora contra su promedio',
    descripcion:
      'Cuánto subió o bajó su valor generado contra el promedio de sus últimas 4 semanas con producción (si tiene menos, contra las que tenga). Es la misma regla de Premios. En un mes, el promedio de sus semanas.',
    unidad: '%',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: ['operadora_id'],
    calcular: async (periodo, p, ctx) => {
      const x = await contexto(ctx)
      const prod = await x.produccion()
      const rankings = await x.rankings(c.semanasDelPeriodo(prod.semanas, periodo))
      return c.mejoraVs4SemPct({ ...prod, rankings }, periodo, p?.operadora_id)
    },
  },
  {
    codigo: 'captura_produccion_a_tiempo',
    grupo: 'captura',
    nombre: 'Producción capturada a tiempo',
    descripcion: `1 si la semana de producción quedó capturada completa antes del jueves siguiente a las ${c.CORTE_CAPTURA.hora}: nada agregado después y con producción de al menos el ${Math.round(c.COBERTURA_MINIMA_CAPTURA * 100)}% de las operadoras que participan en premios. 0 si no. En un mes, la fracción de semanas a tiempo.`,
    unidad: 'semanas',
    direccion: 'mayor_mejor',
    periodo_default: 'semanal',
    parametros: [],
    calcular: async (periodo, _p, ctx) => {
      const x = await contexto(ctx)
      return c.capturaProduccionATiempo(await x.capturaSemanas(), periodo, x.ahora)
    },
  },
  {
    codigo: 'frisa_skus_bajo_reorden',
    grupo: 'frisa',
    nombre: 'Claves Frisa en o debajo del reorden',
    descripcion:
      'Claves de Frisa cuyo disponible en la fábrica (real menos lo apartado) está en o debajo del punto de reorden: las que en Niveles salen CRÍTICO o PEDIR. Es una foto de hoy.',
    unidad: 'SKUs',
    direccion: 'menor_mejor',
    periodo_default: 'actual',
    parametros: [],
    calcular: async (_periodo, _p, ctx) => c.frisaSkusBajoReorden((await (await contexto(ctx)).frisa()).filas),
  },
  {
    codigo: 'frisa_surtidos_vencidos_hoy',
    grupo: 'frisa',
    nombre: 'Órdenes de surtido Frisa vencidas',
    descripcion:
      'Órdenes de surtido de Frisa que todavía no se entregan (pendientes o surtidas) y cuya fecha límite ya pasó. Es una foto de hoy.',
    unidad: 'órdenes',
    direccion: 'menor_mejor',
    periodo_default: 'actual',
    parametros: [],
    calcular: async (_periodo, _p, ctx) => {
      const x = await contexto(ctx)
      return c.frisaSurtidosVencidosHoy((await x.frisa()).surtidos, x.hoy)
    },
  },
]

export const kpiPorCodigo = (codigo) => CATALOGO.find((k) => k.codigo === codigo) || null

// Texto del valor, con su unidad. null → "Sin datos".
export function formatoValor(kpi, valor, periodo) {
  if (valor == null || Number.isNaN(valor)) return 'Sin datos'
  const n = (x, d = 0) => x.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d })
  if (kpi.codigo === 'captura_produccion_a_tiempo') {
    if (periodo?.tipo === 'mensual') return `${n(valor * 100)}%`
    return valor ? 'Sí' : 'No'
  }
  switch (kpi.unidad) {
    case '%':
      return `${kpi.codigo === 'mejora_vs_4sem_pct' && valor > 0 ? '+' : ''}${n(valor, 1)}%`
    case '$':
      return `$${n(valor, 2)}`
    case 'horas':
      return `${n(valor, 1)} h`
    default:
      return `${n(valor)} ${kpi.unidad}`
  }
}
