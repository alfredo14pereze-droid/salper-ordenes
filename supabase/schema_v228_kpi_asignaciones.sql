-- =====================================================================
-- SALPER · V228 — KPIs (Fase 1): asignaciones de KPIs por persona
--
-- SOLO ADITIVO: una tabla nueva y una función de consulta nueva. No modifica
-- ni borra ninguna tabla, columna, función o política existente. Se puede
-- correr dos veces. Rollback al final del archivo.
--
-- 1) kpi_asignaciones: qué KPI del catálogo (src/kpis/catalogo.js) ve cada
--    persona, con su meta, umbrales y periodo. Mientras no exista la pantalla
--    de administración (Fase 2), las metas se cambian por SQL.
--    RLS: admin_general (el "super_admin") hace todo; cualquier usuario con
--    sesión solo LEE sus propias filas (usuario_id = auth.uid()). anon nada.
--    kpi_codigo se valida en el frontend contra el catálogo (no hay tabla de
--    catálogo en la base: las fórmulas viven en el código).
--
-- 2) kpi_captura_semanas(dias, hora): resumen por semana de producción para el
--    KPI captura_produccion_a_tiempo, SIN montos. Hace falta porque Juanis
--    (captura_produccion) no puede leer prod_registros directo (V68). Solo
--    lectura; la pueden llamar quienes capturan o ven montos de producción.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tabla
-- ---------------------------------------------------------------------
create table if not exists public.kpi_asignaciones (
  id               uuid primary key default gen_random_uuid(),
  usuario_id       uuid references public.profiles(id) on delete set null,
  etiqueta_persona text not null,
  kpi_codigo       text not null check (btrim(kpi_codigo) <> ''),
  parametros       jsonb not null default '{}'::jsonb check (jsonb_typeof(parametros) = 'object'),
  periodo          text not null default 'semanal' check (periodo in ('semanal', 'mensual', 'actual')),
  modo             text not null default 'observacion' check (modo in ('observacion', 'meta')),
  meta             numeric,
  umbral_amarillo  numeric,
  umbral_rojo      numeric,
  activo           boolean not null default true,
  orden            integer not null default 0,
  creado_en        timestamptz not null default now(),
  creado_por       uuid default auth.uid()
);

comment on table public.kpi_asignaciones is
  'KPIs Fase 1: qué KPI del catálogo (src/kpis/catalogo.js) ve cada persona. usuario_id nulo = solo aparece en el Tablero general.';

create index if not exists kpi_asignaciones_usuario_idx on public.kpi_asignaciones (usuario_id) where activo;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.kpi_asignaciones enable row level security;

drop policy if exists "KPI admin_general todo" on public.kpi_asignaciones;
create policy "KPI admin_general todo" on public.kpi_asignaciones
  for all to authenticated
  using (coalesce(public.current_user_role(), '') = 'admin_general')
  with check (coalesce(public.current_user_role(), '') = 'admin_general');

drop policy if exists "KPI lectura propias" on public.kpi_asignaciones;
create policy "KPI lectura propias" on public.kpi_asignaciones
  for select to authenticated
  using (usuario_id = auth.uid());

revoke all on public.kpi_asignaciones from public, anon, authenticated;
grant select, insert, update, delete on public.kpi_asignaciones to authenticated;

-- ---------------------------------------------------------------------
-- 2) Resumen de captura por semana (sin montos)
--    corte de cada semana = (fecha_fin + p_dias) a la hora p_hora, hora de Torreón.
--    operadoras_participan = activas que participan en premios HOY.
-- ---------------------------------------------------------------------
create or replace function public.kpi_captura_semanas(p_dias integer default 2, p_hora time default '11:00')
returns table (
  semana_id uuid,
  fecha_inicio date,
  fecha_fin date,
  importada boolean,
  corte timestamp,
  registros integer,
  registros_tarde integer,
  operadoras_con_registro integer,
  operadoras_participan integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (coalesce(public.prod_puede_capturar(), false) or coalesce(public.prod_puede_ver_montos(), false)) then
    raise exception 'No tienes permiso para ver la captura de producción.';
  end if;
  return query
  with part as (
    select o.id from public.prod_operadoras o where o.activo and o.participa_bonos
  )
  select s.id,
         s.fecha_inicio,
         s.fecha_fin,
         s.importada,
         (s.fecha_fin + p_dias) + p_hora,
         count(r.id)::integer,
         count(r.id) filter (where (r.created_at at time zone 'America/Monterrey') > (s.fecha_fin + p_dias) + p_hora)::integer,
         count(distinct r.operadora_id) filter (where r.operadora_id in (select id from part))::integer,
         (select count(*) from part)::integer
    from public.prod_semanas s
    left join public.prod_registros r on r.semana_id = s.id
   group by s.id
   order by s.fecha_inicio;
end; $$;

revoke execute on function public.kpi_captura_semanas(integer, time) from public, anon;
grant execute on function public.kpi_captura_semanas(integer, time) to authenticated;

-- ---------------------------------------------------------------------
-- Comprobación (debe dar: true · 2 · false · true)
-- ---------------------------------------------------------------------
select to_regclass('public.kpi_asignaciones') is not null as tabla,
       (select count(*) from pg_policies where tablename = 'kpi_asignaciones') as politicas,
       has_function_privilege('anon', 'public.kpi_captura_semanas(integer, time)', 'EXECUTE') as anon_ejecuta,
       has_function_privilege('authenticated', 'public.kpi_captura_semanas(integer, time)', 'EXECUTE') as auth_ejecuta;

-- ---------------------------------------------------------------------
-- ROLLBACK (no correr salvo que se quiera quitar todo lo de V228)
-- ---------------------------------------------------------------------
-- drop function if exists public.kpi_captura_semanas(integer, time);
-- drop table if exists public.kpi_asignaciones;
