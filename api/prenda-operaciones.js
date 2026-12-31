import Anthropic from '@anthropic-ai/sdk'
import { verifyUser } from './_chat/auth.js'
import { supabaseDeUsuario } from './_chat/supabaseServer.js'
import { catalogoPara, esquema, instrucciones, limpiarPropuesta, validarFotos } from './_prenda/propuesta.js'

// POST /api/prenda-operaciones — fotos de una prenda → operaciones propuestas
// del catálogo (Cotizador, V237). No guarda nada: la persona revisa la lista y
// guarda su cotización como siempre. El catálogo se lee aquí con la sesión de
// quien pregunta (misma RLS que la app), no se recibe del navegador.
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const MODEL = 'claude-opus-5-6'

export const config = { maxDuration: 180 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }
  const user = await verifyUser(req.headers.authorization)
  if (!user) {
    res.status(401).json({ error: 'Inicia sesión para leer las fotos.' })
    return
  }

  const { fotos, prenda } = req.body || {}
  const errFotos = validarFotos(fotos)
  if (errFotos) {
    res.status(400).json({ error: errFotos })
    return
  }
  const elegida = typeof prenda === 'string' && prenda.trim() ? prenda.trim() : null

  const { data: todas, error: errCatalogo } = await supabaseDeUsuario(req.headers.authorization)
    .from('prod_operaciones')
    .select('folio, prenda, parte, operacion, activa')
    .eq('activa', true)
    .order('folio')
    .limit(5000)
  if (errCatalogo) {
    console.error('[api/prenda-operaciones] catálogo:', errCatalogo)
    res.status(502).json({ error: 'No se pudo leer el catálogo de operaciones. Intenta otra vez.' })
    return
  }
  const ops = catalogoPara(todas, elegida)
  if (!ops.length) {
    res.status(400).json({ error: elegida ? `«${elegida}» no tiene operaciones activas.` : 'No tienes acceso al catálogo de operaciones.' })
    return
  }

  try {
    const response = await anthropic.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema(ops) } },
        system: [{ type: 'text', text: instrucciones(ops), cache_control: { type: 'ephemeral' } }],
        messages: [
          {
            role: 'user',
            content: [
              ...fotos.map((f) => ({ type: 'image', source: { type: 'base64', media_type: f.mediaType, data: f.data } })),
              { type: 'text', text: elegida ? `La prenda es: ${elegida}. Propón sus operaciones.` : 'Di qué prenda es y propón sus operaciones.' },
            ],
          },
        ],
      },
      { timeout: 170_000, maxRetries: 0 },
    )
    if (response.stop_reason !== 'end_turn') throw new Error(`stop_reason ${response.stop_reason}`)
    const raw = JSON.parse(response.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
    res.status(200).json(limpiarPropuesta(raw, ops, elegida))
  } catch (err) {
    console.error('[api/prenda-operaciones] error:', err)
    const ocupado = err instanceof Anthropic.RateLimitError || err?.status === 529
    res.status(502).json({ error: ocupado ? 'El servicio está ocupado. Intenta otra vez en un minuto.' : 'No se pudieron leer las fotos. Intenta otra vez o marca las operaciones a mano en «Por prenda».' })
  }
}
