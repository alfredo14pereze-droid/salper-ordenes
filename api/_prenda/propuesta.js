import { REGLAS } from './reglas.js'

// Lógica pura de /api/prenda-operaciones: qué catálogo se le manda a la IA y
// cómo se limpia lo que contesta. Sin red, para poder probarla.

export const MAX_FOTOS = 4
export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']
// Todas las fotos juntas; Vercel corta el cuerpo en ~4.5 MB.
export const MAX_FOTOS_BASE64 = 4_000_000

// Prendas cuyas hojas también usan operaciones de otra prenda del catálogo.
const TAMBIEN = {
  'CAMISOLA ABIERTA': ['PLAYERA'],
  'CAMISOLA CERRADA': ['PLAYERA'],
  'CHAMARRA DE TRABAJO': ['CHAMARRA CON FORRO'],
}

export function validarFotos(fotos) {
  if (!Array.isArray(fotos) || fotos.length === 0) return 'Falta la foto de la prenda.'
  if (fotos.length > MAX_FOTOS) return `Sube máximo ${MAX_FOTOS} fotos.`
  let total = 0
  for (const f of fotos) {
    if (!f || typeof f.data !== 'string' || !f.data) return 'Una de las fotos llegó vacía.'
    if (!TIPOS_FOTO.includes(f.mediaType)) return 'Formato no soportado. Usa fotos JPG, PNG o WEBP.'
    total += f.data.length
  }
  return total > MAX_FOTOS_BASE64 ? 'Las fotos pesan demasiado. Sube menos o más ligeras.' : null
}

// Operaciones activas que puede escoger la IA: las de la prenda elegida o, si
// no se eligió, todas.
export function catalogoPara(operaciones, prenda) {
  const activas = (operaciones || []).filter((o) => o.activa !== false)
  if (!prenda) return activas
  const prendas = new Set([prenda, ...(TAMBIEN[prenda] || [])])
  return activas.filter((o) => prendas.has(o.prenda))
}

function textoCatalogo(ops) {
  const grupos = new Map()
  for (const o of [...ops].sort((a, b) => a.folio - b.folio)) {
    if (!grupos.has(o.prenda)) grupos.set(o.prenda, [])
    grupos.get(o.prenda).push(`${o.folio} | ${o.parte} | ${o.operacion}`)
  }
  return [...grupos.entries()].map(([p, filas]) => `## ${p}\n${filas.join('\n')}`).join('\n\n')
}

// Solo las reglas de las prendas del catálogo que se manda, y sin folios que
// ya no estén activos.
function textoReglas(ops) {
  const folios = new Set(ops.map((o) => Number(o.folio)))
  const vivos = (l) => l.filter((f) => folios.has(f))
  const prendas = [...new Set(ops.map((o) => o.prenda))].filter((p) => REGLAS[p])
  return prendas
    .map((p) => {
      const filas = REGLAS[p].reglas.map((r) => ({ ...r, folios: vivos(r.folios) })).filter((r) => r.folios.length)
      return [`## ${p}`, `Siempre lleva: ${vivos(REGLAS[p].siempre).join(', ')}`, ...filas.map((r) => `- ${r.si}: ${r.folios.join(', ')}`)].join('\n')
    })
    .join('\n\n')
}

export function instrucciones(ops) {
  const reglas = textoReglas(ops)
  return `Trabajas en SALPER, una fábrica de uniformes. Recibes fotos de UNA prenda y propones qué operaciones de costura lleva, para cotizar su destajo. Una persona de producción revisa tu propuesta antes de usarla.

Cómo hacerlo:
1. Fíjate en la prenda: cuello, puños, mangas, bolsas, cierre o botones, cintura, vivos, bieses, franjas, cortes de otro color, reflejante, pespuntes. Todas las fotos son de la misma prenda. Si sale más de una, analiza la prenda elegida o la principal.
2. Escoge las operaciones SOLO del catálogo de abajo, por su folio. No inventes folios.
3. Arma la secuencia completa para coser la prenda, no solo lo que se nota: si lleva cuello, también van cerrar, voltear y pespuntear el cuello, etc.
4. No pongas dos operaciones que hacen lo mismo de distinta forma (por ejemplo, pegar en recta y pegar en sobrehiladora). Escoge la más probable y márcala "confirmar".
5. Algunas operaciones traen el nombre de un cliente (DOMUS, ULA, UIM, VASCO…). Úsalas solo si la prenda tiene esa misma construcción.

Certeza de cada operación:
- "segura": se ve en las fotos, o la regla de la prenda dice que siempre va.
- "confirmar": la deduces, no se alcanza a ver, o hay otra forma de hacerla. En "motivo" di en pocas palabras qué hay que revisar.

En "rasgos" pon lo que viste, en frases cortas. En "preguntas", máximo 4, lo que la foto no deja saber y cambia las operaciones (por ejemplo, si lleva bolsa trasera). Escribe en español sencillo, como se habla en el taller.

Si las fotos no muestran una prenda, deja "operaciones" vacío y dilo en "preguntas".
${reglas ? `\n# Reglas del taller (borrador)\nSalieron de hojas anteriores. Síguelas, salvo que la foto muestre otra cosa.\n\n${reglas}\n` : ''}
# Catálogo de operaciones (folio | parte | operación)

${textoCatalogo(ops)}`
}

const texto = { type: 'string' }
export function esquema(ops) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['prenda', 'rasgos', 'operaciones', 'preguntas'],
    properties: {
      prenda: { type: 'string', enum: [...new Set(ops.map((o) => o.prenda))].sort(), description: 'Prenda del catálogo a la que corresponde.' },
      rasgos: { type: 'array', items: texto },
      operaciones: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['folio', 'certeza', 'motivo'],
          properties: {
            folio: { type: 'integer' },
            certeza: { type: 'string', enum: ['segura', 'confirmar'] },
            motivo: { type: 'string', description: 'Vacío si es segura.' },
          },
        },
      },
      preguntas: { type: 'array', items: texto },
    },
  }
}

// Quita folios que no están en el catálogo que se mandó y repetidos.
export function limpiarPropuesta(raw, ops, prendaElegida) {
  const porFolio = new Map(ops.map((o) => [Number(o.folio), o]))
  const vistos = new Set()
  const operaciones = []
  for (const o of Array.isArray(raw?.operaciones) ? raw.operaciones : []) {
    const folio = Number(o?.folio)
    if (!porFolio.has(folio) || vistos.has(folio)) continue
    vistos.add(folio)
    const segura = o.certeza === 'segura'
    operaciones.push({ folio, certeza: segura ? 'segura' : 'confirmar', motivo: segura || typeof o.motivo !== 'string' ? '' : o.motivo.trim() })
  }
  operaciones.sort((a, b) => a.folio - b.folio)
  const frases = (l, max) => (Array.isArray(l) ? l : []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()).slice(0, max)
  const existe = ops.some((o) => o.prenda === raw?.prenda)
  return {
    prenda: prendaElegida || (existe ? raw.prenda : null),
    rasgos: frases(raw?.rasgos, 15),
    operaciones,
    preguntas: frases(raw?.preguntas, 4),
    conReglas: Boolean(REGLAS[prendaElegida || raw?.prenda]),
  }
}
