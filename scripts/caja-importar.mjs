// Importa UNA VEZ el Google Sheet "Caja Chica" (CSV) a la base (V229).
//
//   node scripts/caja-importar.mjs <archivo.csv> <saldo esperado> <salida.sql>
//
// 1) Lee las columnas B–E desde "SALDO INICIAL" y el conteo de billetes (H–J).
// 2) Recalcula el saldo y lo compara con la columna F, fila por fila.
// 3) Solo si TODO cuadra escribe el SQL. Ese SQL se detiene si ya hay
//    movimientos o arqueos, y vuelve a comprobar cada saldo en la base.
//
// El repo es público: ni el CSV ni el SQL generado se guardan aquí.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export function leerCsv(texto) {
  const filas = []
  let fila = []
  let campo = ''
  let comillas = false
  const t = texto.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (comillas) {
      if (c !== '"') campo += c
      else if (t[i + 1] === '"') { campo += '"'; i++ } else comillas = false
    } else if (c === '"') comillas = true
    else if (c === ',') { fila.push(campo); campo = '' } else if (c === '\n') { fila.push(campo.replace(/\r$/, '')); filas.push(fila); fila = []; campo = '' } else campo += c
  }
  if (campo || fila.length) { fila.push(campo.replace(/\r$/, '')); filas.push(fila) }
  return filas
}

// Centavos enteros; null si está vacío; NaN si no se entiende.
export function centavos(texto) {
  const t = String(texto ?? '').replace(/[$\s]/g, '')
  if (!t) return null
  if (!/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(t)) return NaN
  return Math.round(Number(t.replace(/,/g, '')) * 100)
}

const MESES = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, OCT: 10, NOV: 11, DIC: 12 }
// dd/mm/aaaa, dd/mm/aa o dd/OCT/aaaa → 'aaaa-mm-dd'; null si no es una fecha real.
export function fechaIso(texto) {
  const m = /^(\d{1,2})\/(\d{1,2}|[A-Z]{3})\/(\d{4}|\d{2})$/.exec(String(texto ?? '').trim().toUpperCase())
  if (!m) return null
  const [d, mes, a] = [Number(m[1]), MESES[m[2]] || Number(m[2]), m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])]
  const f = new Date(Date.UTC(a, mes - 1, d))
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null
  return f.toISOString().slice(0, 10)
}

const DENOMINACIONES = ['1000', '500', '200', '100', '50', '20', '10', '5', '2', '1', '0.5']

export function analizar(filas) {
  const movimientos = []
  const problemas = []
  const arqueo = { conteo: Object.fromEntries(DENOMINACIONES.map((d) => [d, 0])), cambio: 0, total: 0 }
  const vistas = new Set()
  let fecha = null
  let saldo = 0
  const inicio = filas.findIndex((f) => /^SALDO INICIAL/i.test((f[2] || '').trim()))
  if (inicio < 0) return { movimientos, problemas: [{ linea: 0, motivo: 'No encontré la fila SALDO INICIAL' }], arqueo }

  for (let i = inicio; i < filas.length; i++) {
    const linea = i + 1
    const f = filas[i].map((c) => c.trim())
    const avisar = (motivo) => problemas.push({ linea, concepto: f[2], motivo })

    // Tabla "Dinero" (H–J), al lado de los movimientos.
    if (f[7] === 'CAMBIO' || DENOMINACIONES.includes(f[7])) {
      const n = centavos(f[8])
      const esperado = centavos(f[9])
      if (Number.isNaN(n) || Number.isNaN(esperado)) avisar(`Conteo de ${f[7]} no se entiende`)
      else if (f[7] === 'CAMBIO') { arqueo.cambio = (esperado || n || 0) / 100; vistas.add(f[7]) } else {
        arqueo.conteo[f[7]] = (n || 0) / 100
        if (Math.round((n || 0) * Number(f[7])) !== (esperado || 0)) avisar(`El total de ${f[7]} no cuadra con su cantidad`)
        vistas.add(f[7])
      }
    }

    const [, B, concepto, C, D, F] = f
    const cargo = centavos(C)
    const deposito = centavos(D)
    const sheet = centavos(F)
    if (i === inicio) {
      fecha = fechaIso(B) || fechaIso(concepto.replace(/^SALDO INICIAL\s*/i, ''))
      if (!fecha) avisar('No entiendo la fecha del saldo inicial')
      if (!(sheet > 0)) avisar('No entiendo el monto del saldo inicial')
      saldo = sheet
      movimientos.push({ linea, fecha, concepto, tipo: 'saldo_inicial', centavos: sheet, saldo })
      continue
    }
    // Filas de relleno del final: sin fecha, concepto ni montos (o "Total").
    if (!concepto && cargo === null && deposito === null && (!B || /^total$/i.test(B))) continue

    if (B && B !== '"') {
      const nueva = fechaIso(B)
      if (!nueva) avisar(`Fecha que no entiendo: ${B}`)
      else { if (nueva < fecha) avisar(`La fecha ${B} es anterior a la de arriba: cambiaría el orden`); fecha = nueva }
    } else if (!B) avisar('Sin fecha')
    if (!concepto) avisar('Sin concepto')
    if (Number.isNaN(cargo) || Number.isNaN(deposito)) { avisar('Monto que no entiendo'); continue }
    if (cargo === null && deposito === null) { avisar('Sin cargo ni depósito'); continue }
    if (cargo !== null && deposito !== null) { avisar('Tiene cargo y depósito a la vez'); continue }
    const tipo = cargo !== null ? 'cargo' : 'deposito'
    const monto = cargo ?? deposito
    if (monto <= 0) { avisar('El monto no es mayor a cero'); continue }
    saldo += tipo === 'cargo' ? -monto : monto
    if (saldo !== sheet) avisar(`Saldo calculado ${(saldo / 100).toFixed(2)} y en el Sheet ${F}`)
    movimientos.push({ linea, fecha, concepto, tipo, centavos: monto, saldo })
  }
  for (const d of ['CAMBIO', ...DENOMINACIONES]) if (!vistas.has(d)) problemas.push({ linea: 0, motivo: `Falta ${d} en la tabla Dinero` })
  arqueo.total = Math.round(DENOMINACIONES.reduce((t, d) => t + arqueo.conteo[d] * Number(d) * 100, arqueo.cambio * 100)) / 100
  return { movimientos, problemas, arqueo }
}

const literal = (s) => `'${String(s).replace(/'/g, "''")}'`

export function generarSql({ movimientos, arqueo }) {
  const final = (movimientos[movimientos.length - 1].saldo / 100).toFixed(2)
  const valores = movimientos
    .map((m, i) => `  (${i + 1}, ${literal(m.fecha)}::date, ${literal(m.concepto)}, ${literal(m.tipo)}, ${(m.centavos / 100).toFixed(2)}, ${(m.saldo / 100).toFixed(2)})`)
    .join(',\n')
  return `-- Importación única de Caja Chica (datos reales: no subir al repo).
begin;
lock table public.caja_chica_movimientos, public.caja_chica_arqueos in share row exclusive mode;

create temp table caja_importar (n int primary key, fecha date, concepto text, tipo text, monto numeric(12,2), saldo numeric(12,2)) on commit drop;
insert into caja_importar values
${valores};

do $importar$
declare
  v_quien uuid;
  v_malas int;
  v_base bigint;
begin
  if exists (select 1 from public.caja_chica_movimientos where eliminado_en is null)
     or exists (select 1 from public.caja_chica_arqueos) then
    raise exception 'La caja ya tiene movimientos o arqueos: no se importó nada.';
  end if;
  if (select count(*) from public.profiles where role = 'admin_general') <> 1 then
    raise exception 'Se esperaba un solo admin_general: no se importó nada.';
  end if;
  select id into v_quien from public.profiles where role = 'admin_general';
  select coalesce(max(orden), 0) into v_base from public.caja_chica_movimientos;

  insert into public.caja_chica_movimientos (fecha, concepto, tipo, monto, orden, creado_por)
  select fecha, concepto, tipo, monto, v_base + n, v_quien from caja_importar order by n;
  perform setval(pg_get_serial_sequence('public.caja_chica_movimientos', 'orden'), v_base + ${movimientos.length});

  select count(*) into v_malas
    from caja_importar i
    full join public.caja_chica_movimientos_saldo s on s.orden = v_base + i.n
   where i.n is null or s.id is null or s.saldo <> i.saldo or s.concepto <> i.concepto or s.fecha <> i.fecha;
  if v_malas > 0 then
    raise exception '% filas no cuadran con el Sheet: no se importó nada.', v_malas;
  end if;

  insert into public.caja_chica_arqueos (conteo, cambio, total_contado, saldo_sistema, notas, creado_por)
  values (${literal(JSON.stringify(arqueo.conteo))}::jsonb, ${arqueo.cambio.toFixed(2)}, ${arqueo.total.toFixed(2)}, ${final}, 'Conteo importado del Google Sheet', v_quien);
end $importar$;
commit;

-- Comprobación (debe dar: ${movimientos.length} · ${final} · ${arqueo.total.toFixed(2)} · ${(arqueo.total - Number(final)).toFixed(2)})
select (select count(*) from public.caja_chica_movimientos_saldo) as movimientos,
       (select sum(case tipo when 'cargo' then -monto else monto end) from public.caja_chica_movimientos where eliminado_en is null) as saldo_disponible,
       (select total_contado from public.caja_chica_arqueos order by fecha_hora desc limit 1) as contado,
       (select diferencia from public.caja_chica_arqueos order by fecha_hora desc limit 1) as diferencia;
`
}

function principal([csv, esperado, salida]) {
  if (!csv || !esperado || !salida) throw new Error('Uso: node scripts/caja-importar.mjs <archivo.csv> <saldo esperado> <salida.sql>')
  const repo = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'))
  const carpeta = realpathSync(dirname(resolve(salida)))
  if (carpeta === repo || carpeta.startsWith(repo + sep)) throw new Error('La salida trae datos reales: escríbela fuera del repo.')
  if (existsSync(salida)) throw new Error(`Ya existe ${salida}`)
  const r = analizar(leerCsv(readFileSync(csv, 'utf8')))
  const final = r.movimientos.at(-1)?.saldo
  if (final !== centavos(esperado)) r.problemas.push({ linea: 0, motivo: `Saldo final ${final / 100}, esperado ${esperado}` })
  const de = (t) => r.movimientos.filter((m) => m.tipo === t)
  const suma = (l) => l.reduce((t, m) => t + m.centavos, 0) / 100
  console.log({
    movimientos: r.movimientos.length, cargos: [de('cargo').length, suma(de('cargo'))], depositos: [de('deposito').length, suma(de('deposito'))],
    saldoInicial: suma(de('saldo_inicial')), saldoFinal: final / 100, desde: r.movimientos[0]?.fecha, hasta: r.movimientos.at(-1)?.fecha,
    arqueo: r.arqueo, diferencia: r.arqueo.total - final / 100, problemas: r.problemas.length,
  })
  if (r.problemas.length) {
    console.table(r.problemas)
    throw new Error('No se generó el SQL: hay filas por revisar.')
  }
  writeFileSync(salida, generarSql(r), { mode: 0o600 })
  console.log('SQL listo.')
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { principal(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exitCode = 1 }
}
