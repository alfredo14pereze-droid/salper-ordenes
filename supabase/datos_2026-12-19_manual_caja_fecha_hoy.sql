-- Datos 2026-12-19 — Manual «Caja Chica»: la fecha empieza en hoy.
-- Cambia solo ese renglón y solo si sigue como estaba.
update public.manuales
   set contenido = replace(contenido,
         '2. Revisa la **Fecha**. Se queda la última que usaste, para capturar varios del mismo día.',
         '2. La **Fecha** ya dice hoy. Si el movimiento es de otro día, cámbiala; al guardar regresa a hoy.')
 where clave = 'caja-chica' and eliminado_en is null
   and contenido like '%Se queda la última que usaste%';

-- Comprobación (debe dar: true)
select bool_and(contenido like '%La **Fecha** ya dice hoy%') as manual
  from public.manuales where clave = 'caja-chica' and eliminado_en is null;
