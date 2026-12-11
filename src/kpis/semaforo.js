// KPIs — semáforo y puntaje (una sola lógica para "Mis KPIs" y el Tablero).
//
//   Sin datos                          → gris, "Sin datos"
//   modo 'observacion' o sin meta      → gris, "En observación"
//   modo 'meta', mayor es mejor        → verde si valor ≥ meta; amarillo si
//                                        valor ≥ umbral_amarillo; si no, rojo
//   modo 'meta', menor es mejor        → verde si valor ≤ meta; amarillo si
//                                        valor ≤ umbral_amarillo; si no, rojo
// (Sin umbral_amarillo, lo que no es verde es rojo. umbral_rojo se guarda pero
// hoy no cambia el color: rojo es "todo lo demás".)

const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x))

export const PUNTOS = { verde: 100, amarillo: 50, rojo: 0 }

export const LEYENDAS = {
  verde: 'En meta',
  amarillo: 'Cerca de la meta',
  rojo: 'Fuera de meta',
}

// kpi = entrada del catálogo; asignacion = fila de kpi_asignaciones (o {});
// valor = número o null.
export function semaforo(kpi, asignacion, valor) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return { color: 'gris', leyenda: 'Sin datos', cuenta: false }
  const meta = num(asignacion?.meta)
  if (asignacion?.modo !== 'meta' || meta === null) return { color: 'gris', leyenda: 'En observación', cuenta: false }
  const v = Number(valor)
  const amarillo = num(asignacion.umbral_amarillo)
  const mayor = kpi?.direccion !== 'menor_mejor'
  let color
  if (mayor ? v >= meta : v <= meta) color = 'verde'
  else if (amarillo !== null && (mayor ? v >= amarillo : v <= amarillo)) color = 'amarillo'
  else color = 'rojo'
  return { color, leyenda: LEYENDAS[color], cuenta: true }
}

// Puntaje general: promedio de verde=100, amarillo=50, rojo=0 de los KPIs en
// modo 'meta' con datos. Los de observación o sin datos no cuentan.
// null = "Sin metas definidas".
export function puntaje(semaforos) {
  const cuentan = (semaforos || []).filter((s) => s?.cuenta)
  if (!cuentan.length) return null
  return cuentan.reduce((a, s) => a + PUNTOS[s.color], 0) / cuentan.length
}

export function resumenColores(semaforos) {
  const r = { verde: 0, amarillo: 0, rojo: 0, observacion: 0, sinDatos: 0 }
  for (const s of semaforos || []) {
    if (!s) continue
    if (s.cuenta) r[s.color] += 1
    else if (s.leyenda === 'Sin datos') r.sinDatos += 1
    else r.observacion += 1
  }
  return r
}
