import { useEffect, useState } from 'react'
import Modal from '../talleros/Modal'
import { formatoValor, kpiPorCodigo, etiquetaEtapa } from '../../kpis/catalogo'
import { semaforo } from '../../kpis/semaforo'

// KPIs — piezas compartidas por "Mis KPIs" (inicio) y el Tablero general.

// Encabezados legibles para las tablas de detalle.
const COLUMNAS = {
  folio: 'Orden',
  cliente: 'Cliente',
  terminado: 'Terminada',
  entrega: 'Entrega',
  aTiempo: 'A tiempo',
  estado: 'Estado',
  confirmada: 'Confirmada',
  terminada: 'Terminada',
  horas: 'Horas hábiles',
  completada: 'Completada',
  motivo: 'Sin medir',
  tallas: 'Tallas',
  faltan: 'Con faltante',
  sobran: 'Con sobrante',
  exacta: 'Exacta',
  semana: 'Semana',
  corte: 'Corte',
  registros: 'Registros',
  tarde: 'Después del corte',
  operadoras: 'Operadoras',
  valor: 'Valor',
  lugar: 'Lugar',
  mejora: 'Mejora %',
  baseSemanas: 'Semanas base',
  clave: 'Clave',
  disponible: 'Disponible',
  reorden: 'Reorden',
  oc: 'OC',
  planta: 'Planta',
  limite: 'Fecha límite',
}

const MOTIVOS = {
  sin_inicio: 'Sin inicio',
  de_corrido: 'De corrido',
  fuera_horario: 'Fuera de horario',
  en_pausa: 'Todo en pausa',
}

function celda(k, v) {
  if (v === true) return 'Sí'
  if (v === false) return 'No'
  if (v == null) return '—'
  if (k === 'motivo') return MOTIVOS[v] || v
  if (typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString('es-MX') : v.toLocaleString('es-MX', { maximumFractionDigits: 2 })
  return String(v)
}

export function TablaDetalle({ filas }) {
  if (!filas?.length) return null
  const cols = Object.keys(filas[0])
  return (
    <div className="table-scroll">
      <table className="simple-table kpis-detalle">
        <thead>
          <tr>{cols.map((c) => <th key={c}>{COLUMNAS[c] || c}</th>)}</tr>
        </thead>
        <tbody>
          {filas.slice(0, 200).map((f, i) => (
            <tr key={i}>{cols.map((c) => <td key={c}>{celda(c, f[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {filas.length > 200 && <p className="stat-card__hint">Se muestran 200 de {filas.length}.</p>}
    </div>
  )
}

// Nombre con su parámetro: "Etapas completadas · Corte".
export function tituloAsignacion(kpi, asignacion) {
  const etapa = asignacion?.parametros?.etapa
  return etapa ? `${kpi.nombre} · ${etiquetaEtapa(etapa === 'costura' ? 'produccion' : etapa)}` : kpi.nombre
}

export function DetalleKpi({ kpi, resultado, periodo, titulo, conLista, onClose }) {
  return (
    <Modal title={titulo || kpi.nombre} onClose={onClose}>
      <p>
        <strong>¿Cómo se calcula?</strong> {kpi.descripcion}
      </p>
      <p className="stat-card__hint">{kpi.direccion === 'mayor_mejor' ? 'Mientras más alto, mejor.' : 'Mientras más bajo, mejor.'}</p>
      {resultado?.detalle?.texto && <p>{resultado.detalle.texto}</p>}
      {periodo && (
        <p className="stat-card__hint">
          {kpi.periodo_default === 'actual' ? 'Foto de hoy.' : `Periodo: ${periodo.etiqueta} (${periodo.rango}).`}
        </p>
      )}
      {conLista && <TablaDetalle filas={resultado?.detalle?.filas} />}
    </Modal>
  )
}

// Tarjeta con semáforo. `asignacion` = fila de kpi_asignaciones (o null en el
// tablero de validación). `resultado` = { valor, detalle } | { error } | undefined (cargando).
export function KpiTarjeta({ kpi, asignacion, resultado, periodo, titulo, conLista = false }) {
  const [abierto, setAbierto] = useState(false)
  const cargando = !resultado
  const sem = cargando || resultado.error ? null : semaforo(kpi, asignacion, resultado.valor)
  const meta = asignacion?.meta != null && asignacion.meta !== '' ? Number(asignacion.meta) : null
  return (
    <div className={`stat-card kpi-card kpi-card--${sem?.color || 'gris'}`}>
      <span className="stat-card__label">{titulo || tituloAsignacion(kpi, asignacion)}</span>
      <span className={`stat-card__value${!cargando && resultado.valor == null ? ' kpi-card__sin-datos' : ''}`}>
        {cargando ? '…' : resultado.error ? 'Error' : formatoValor(kpi, resultado.valor, periodo)}
      </span>
      {meta != null && <span className="kpi-card__meta-valor">Meta: {formatoValor(kpi, meta, periodo)}</span>}
      {sem && (
        <span className={`kpi-semaforo kpi-semaforo--${sem.color}`}>
          <span className="kpi-semaforo__punto" aria-hidden="true" />
          {sem.leyenda}
        </span>
      )}
      {resultado?.error && <span className="stat-card__hint form-error">{resultado.error}</span>}
      {conLista && resultado?.detalle?.texto && <span className="stat-card__hint">{resultado.detalle.texto}</span>}
      <button type="button" className="btn btn--ghost btn--small kpi-card__boton" onClick={() => setAbierto(true)}>
        ¿Cómo se calcula?
      </button>
      {abierto && (
        <DetalleKpi
          kpi={kpi}
          resultado={resultado}
          periodo={periodo}
          titulo={titulo || tituloAsignacion(kpi, asignacion)}
          conLista={conLista}
          onClose={() => setAbierto(false)}
        />
      )}
    </div>
  )
}

// Tarjeta para un código que ya no existe en el catálogo (se valida aquí, en
// el frontend: la base no conoce el catálogo).
export function KpiDesconocido({ asignacion }) {
  return (
    <div className="stat-card kpi-card kpi-card--gris">
      <span className="stat-card__label">KPI desconocido</span>
      <span className="stat-card__hint">
        El código <code>{asignacion.kpi_codigo}</code> no está en el catálogo. Revisa la asignación.
      </span>
    </div>
  )
}

// Calcula una lista de asignaciones. periodoDe(asignacion) → periodo.
// Regresa { [asignacion.id]: resultado } que se va llenando.
export function useResultadosAsignaciones(asignaciones, periodoDe, ctx) {
  const [resultados, setResultados] = useState({})
  useEffect(() => {
    if (!asignaciones || !ctx) return undefined
    let vivo = true
    setResultados({})
    for (const a of asignaciones) {
      const kpi = kpiPorCodigo(a.kpi_codigo)
      if (!kpi) continue
      kpi
        .calcular(periodoDe(a), a.parametros || {}, ctx)
        .then((r) => vivo && setResultados((prev) => ({ ...prev, [a.id]: r })))
        .catch((e) => vivo && setResultados((prev) => ({ ...prev, [a.id]: { valor: null, error: e.message || String(e) } })))
    }
    return () => {
      vivo = false
    }
  }, [asignaciones, periodoDe, ctx])
  return resultados
}
