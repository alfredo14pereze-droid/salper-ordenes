import { supabase } from '../lib/supabaseClient'

// Lecturas ligeras para el buscador global: solo las columnas en que se busca
// y las que se muestran. La base sigue aplicando sus permisos (RLS).
const PAGINA = 1000

// Supabase corta cada consulta en 1,000 filas: se pide por páginas, con un
// orden fijo (id) para no repetir ni saltarse ninguna.
async function leerTodas(consulta) {
  const filas = []
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await consulta().order('id').range(desde, desde + PAGINA - 1)
    if (error) throw error
    filas.push(...(data || []))
    if (!data || data.length < PAGINA) return filas
  }
}

const CONSULTAS = {
  ordenes: () => supabase.from('orders')
    .select('id, order_number, client_name, status, created_at, cancelled_at, equipo, numero_corte, order_type_key, folios_externos, folio_externo, frisa_producto')
    .is('eliminada_en', null),
  colegio: () => supabase.from('colegio_pedidos').select('id, folio, cliente_nombre, cliente_referencia, fecha_pedido').is('eliminado_en', null),
  pendientes: () => supabase.from('pf_pendientes').select('id, folio, cliente_nombre, estado, created_at'),
}

// grupos: los que el rol puede ver. Si uno falla, los demás sí salen.
export async function cargarBuscadorGlobal(grupos) {
  if (!supabase) return { datos: {}, fallaron: grupos }
  const res = await Promise.allSettled(grupos.map((g) => leerTodas(CONSULTAS[g])))
  const datos = {}
  const fallaron = []
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') datos[grupos[i]] = r.value
    else {
      console.error(`Buscador global: no cargó ${grupos[i]}`, r.reason)
      fallaron.push(grupos[i])
    }
  })
  return { datos, fallaron }
}
