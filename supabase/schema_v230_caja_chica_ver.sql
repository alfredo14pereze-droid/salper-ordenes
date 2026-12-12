-- =====================================================================
-- SALPER · V230 — Caja Chica: solo vista para admin_fabrica y admin_tienda
--
-- Agrega el permiso 'caja.ver' (solo lectura) y cambia las 2 políticas de
-- LECTURA de la V229 para aceptarlo. Las funciones que escriben NO cambian:
-- siguen pidiendo 'caja.usar', que solo tiene admin_general.
-- También actualiza el manual «Caja Chica». No toca movimientos ni arqueos.
-- Se puede correr dos veces. Rollback al final.
-- =====================================================================
begin;

insert into public.permisos_catalogo (clave, modulo, etiqueta, descripcion, nivel, orden) values
  ('caja.ver', 'Caja Chica', 'Ver Caja Chica',
   'Ver movimientos, saldo y arqueos sin poder cambiar nada. Información sensible.', 'ver', 89)
on conflict (clave) do nothing;

insert into public.rol_permisos (rol, clave) values
  ('admin_general', 'caja.ver'), ('admin_fabrica', 'caja.ver'), ('admin_tienda', 'caja.ver')
on conflict do nothing;

-- Quien captura también puede ver.
create or replace function public.caja_chica_puede_ver() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.tiene_permiso('caja.ver') or public.tiene_permiso('caja.usar'), false)
$$;
revoke execute on function public.caja_chica_puede_ver() from public, anon;
grant execute on function public.caja_chica_puede_ver() to authenticated;

drop policy if exists "Caja chica lectura movimientos" on public.caja_chica_movimientos;
create policy "Caja chica lectura movimientos" on public.caja_chica_movimientos
  for select to authenticated using ((select public.caja_chica_puede_ver()));

drop policy if exists "Caja chica lectura arqueos" on public.caja_chica_arqueos;
create policy "Caja chica lectura arqueos" on public.caja_chica_arqueos
  for select to authenticated using ((select public.caja_chica_puede_ver()));

update public.manuales
   set contenido = replace(contenido,
         '- **Solo administración general.** A los demás no les sale en el menú y no pueden leer sus datos.',
         '- **Administración general**: captura, corrige y guarda arqueos.' || chr(10) ||
         '- **Administración de fábrica y de tienda**: solo ven y descargan. No les salen los botones para cambiar.' || chr(10) ||
         '- A los demás no les sale en el menú y no pueden leer sus datos.')
 where clave = 'caja-chica' and eliminado_en is null;

commit;

-- Comprobación (debe dar:
--   admin_general · admin_fabrica, admin_general, admin_tienda · 2 · false · true)
select
  (select string_agg(rol, ', ' order by rol) from public.rol_permisos where clave = 'caja.usar') as editan,
  (select string_agg(rol, ', ' order by rol) from public.rol_permisos where clave = 'caja.ver') as ven,
  (select count(*) from pg_policies where schemaname = 'public' and tablename like 'caja_chica_%'
      and cmd = 'SELECT' and qual like '%caja_chica_puede_ver%') as politicas,
  has_table_privilege('authenticated', 'public.caja_chica_movimientos', 'INSERT, UPDATE, DELETE') as escribe_directo,
  (select bool_and(contenido like '%solo ven y descargan%') from public.manuales
    where clave = 'caja-chica' and eliminado_en is null) as manual;

-- ROLLBACK (regresa a que solo admin_general vea):
-- drop policy "Caja chica lectura movimientos" on public.caja_chica_movimientos;
-- create policy "Caja chica lectura movimientos" on public.caja_chica_movimientos
--   for select to authenticated using ((select public.caja_chica_puede()));
-- drop policy "Caja chica lectura arqueos" on public.caja_chica_arqueos;
-- create policy "Caja chica lectura arqueos" on public.caja_chica_arqueos
--   for select to authenticated using ((select public.caja_chica_puede()));
-- drop function public.caja_chica_puede_ver();
-- delete from public.permisos_catalogo where clave = 'caja.ver';
