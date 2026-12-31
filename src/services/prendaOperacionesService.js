import { supabase } from '../lib/supabaseClient'
import { fileToBase64 } from './documentOcrService'

// V237 — manda las fotos de una prenda a /api/prenda-operaciones y regresa las
// operaciones propuestas: { prenda, rasgos, operaciones: [{ folio, certeza,
// motivo }], preguntas, conReglas }. No guarda nada.
export async function proponerOperaciones(files, prenda) {
  if (!supabase) return { data: null, error: new Error('Supabase no está configurado.') }
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return { data: null, error: new Error('Inicia sesión para leer las fotos.') }

  let res
  try {
    const fotos = await Promise.all(files.map(async (f) => ({ data: await fileToBase64(f), mediaType: f.type })))
    res = await fetch('/api/prenda-operaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ fotos, prenda: prenda || null }),
    })
  } catch {
    return { data: null, error: new Error('No se pudo conectar para leer las fotos. Revisa tu conexión.') }
  }
  const body = await res.json().catch(() => null)
  if (!res.ok || !body) return { data: null, error: new Error(body?.error || 'No se pudieron leer las fotos. Intenta otra vez.') }
  return { data: body, error: null }
}
