-- Datos 2026-12-24 — Manual «Nueva orden»: ya no se capturan folios del control anterior (V235).
-- Cambia solo ese texto y solo si sigue como estaba.
update public.manuales
   set contenido = replace(contenido, 'agregar **Folios del control anterior**, **Notas', 'agregar **Notas')
 where eliminado_en is null
   and contenido like '%agregar **Folios del control anterior**, **Notas%';

-- Comprobación (debe dar: 0)
select count(*) from public.manuales where eliminado_en is null and contenido ilike '%folios del control anterior%';
