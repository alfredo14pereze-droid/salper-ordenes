-- Datos 2026-12-21 — ATR: Mandil con logotipo ATR + el módulo se llama «ATR».
-- Fuente: OC C20588 de ATR (planta Saulo): "MANDIL CON LOGOTIPO ATR", 20 piezas.
-- La OC no trae color, tela ni talla: se da de alta sin color ni tela y con una
-- sola talla (UNITALLA). Se puede correr dos veces. No borra nada ni crea existencias.

-- 1) Producto
insert into public.productos (cliente_id, nombre, garment, color, tallas, especificaciones, pendiente_validar)
select public.atr_cliente_id(), 'Mandil con logotipo ATR', 'Mandil', null, array['UNITALLA'], '{}'::jsonb, false
where public.atr_cliente_id() is not null
  and not exists (select 1 from public.productos
                  where cliente_id = public.atr_cliente_id() and lower(nombre) = 'mandil con logotipo atr');

-- 2) Nombre del módulo en Roles y permisos
update public.permisos_catalogo set modulo = 'ATR' where clave like 'atr.%' and modulo = 'Inventario ATR';

-- 3) Manuales (solo cambia esos textos; lo demás queda igual)
update public.manuales
   set titulo = 'ATR',
       contenido = replace(replace(replace(contenido,
         '**Inventario ATR', '**ATR'),
         'cliente al que solo le hacemos batas: el **inventario** por bata y talla',
         'cliente al que le hacemos batas y mandiles: el **inventario** por producto y talla'),
         '5. Toca un número para ver el historial',
         E'5. El **Mandil con logotipo ATR** sale al final, con su existencia en la columna **UNITALLA** (no lleva color, bolsa ni talla).\n6. Toca un número para ver el historial')
 where clave = 'atr' and eliminado_en is null and titulo = 'Inventario ATR';
update public.manuales
   set contenido = replace(contenido, '**Inventario ATR → ', '**ATR → ')
 where clave = 'nueva-orden' and eliminado_en is null and contenido like '%**Inventario ATR → %';

-- Comprobación (debe dar: 1 · 0 · true · true)
select
  (select count(*) from public.productos where cliente_id = public.atr_cliente_id()
     and nombre = 'Mandil con logotipo ATR' and tallas = array['UNITALLA'])                    as mandil,
  (select count(*) from public.permisos_catalogo where modulo = 'Inventario ATR')              as permisos_nombre_viejo,
  (select bool_and(titulo = 'ATR' and contenido like '%columna **UNITALLA**%' and contenido not like '%Inventario ATR%')
     from public.manuales where clave = 'atr' and eliminado_en is null)                        as manual_atr,
  (select bool_and(contenido not like '%Inventario ATR%')
     from public.manuales where clave = 'nueva-orden' and eliminado_en is null)                as manual_nueva_orden;
