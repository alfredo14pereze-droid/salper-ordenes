-- =====================================================================
-- SALPER · Datos 2026-12-10 — KPIs: asignaciones iniciales (requiere V228)
--
-- Todas en modo 'observacion' (sin meta: tarjeta gris "En observación").
-- Solo INSERT. Se puede correr dos veces: no repite una asignación que ya
-- exista (misma persona + KPI + parámetros). Si falta alguna cuenta, no
-- inserta nada (revisa al inicio).
--
-- Operadoras: una fila por cada operadora ACTIVA de prod_operadoras, con
-- usuario_id nulo (solo salen en el Tablero general), aunque Adriana Aguirre,
-- Jaqui Romero y Juanis Gonzalez coincidan con una cuenta: su valor generado
-- se lee con la función de Premios, que su rol no puede llamar.
-- =====================================================================

do $$
declare
  faltan text;
begin
  select string_agg(n, ', ') into faltan
    from (values
      ('c5a1d745-37f7-4336-827f-d16db14b2e1a'::uuid, 'Salva'),
      ('1abe9b51-ad6c-43fa-a8d5-5e3a1d972bb1', 'Pancho'),
      ('6d8719f1-2674-4139-bd24-a1a15c98d9b4', 'Toño'),
      ('58b6f481-3d42-47d5-9151-7e6ff5810732', 'Carmen'),
      ('93482f16-bae1-4ba7-8880-a847e56e615d', 'Samuel'),
      ('67e66575-02a6-4cd4-9695-571369048427', 'Adriana'),
      ('2eff0480-e0dd-4489-8e31-b6d8e5e4a0ec', 'Jaqui'),
      ('29215d73-529e-42d2-85a6-54b05d2ee4a0', 'Juanis'),
      ('4edb166b-e790-4f9b-90bb-cc76bb9b25de', 'Alfredo')
    ) as v(id, n)
   where not exists (select 1 from public.profiles p where p.id = v.id);
  if faltan is not null then
    raise exception 'No existen estas cuentas: %', faltan;
  end if;
end $$;

with nuevas (usuario_id, etiqueta_persona, kpi_codigo, parametros, periodo, orden) as (
  values
  -- Salva (administración de fábrica)
  ('c5a1d745-37f7-4336-827f-d16db14b2e1a'::uuid, 'Salva', 'ordenes_a_tiempo_pct', '{}'::jsonb, 'semanal', 1),
  ('c5a1d745-37f7-4336-827f-d16db14b2e1a', 'Salva', 'ordenes_atrasadas_hoy', '{}', 'actual', 2),
  ('c5a1d745-37f7-4336-827f-d16db14b2e1a', 'Salva', 'lead_time_promedio_horas', '{}', 'semanal', 3),
  -- Pancho (corte)
  ('1abe9b51-ad6c-43fa-a8d5-5e3a1d972bb1', 'Pancho', 'etapa_completadas', '{"etapa":"corte"}', 'semanal', 1),
  ('1abe9b51-ad6c-43fa-a8d5-5e3a1d972bb1', 'Pancho', 'etapa_horas_promedio', '{"etapa":"corte"}', 'semanal', 2),
  -- Toño (bordado)
  ('6d8719f1-2674-4139-bd24-a1a15c98d9b4', 'Toño', 'etapa_completadas', '{"etapa":"bordado"}', 'semanal', 1),
  ('6d8719f1-2674-4139-bd24-a1a15c98d9b4', 'Toño', 'etapa_horas_promedio', '{"etapa":"bordado"}', 'semanal', 2),
  -- Carmen (costura = etapa 'produccion')
  ('58b6f481-3d42-47d5-9151-7e6ff5810732', 'Carmen', 'etapa_completadas', '{"etapa":"produccion"}', 'semanal', 1),
  ('58b6f481-3d42-47d5-9151-7e6ff5810732', 'Carmen', 'etapa_horas_promedio', '{"etapa":"produccion"}', 'semanal', 2),
  -- Samuel (sublimado)
  ('93482f16-bae1-4ba7-8880-a847e56e615d', 'Samuel', 'etapa_completadas', '{"etapa":"sublimado"}', 'semanal', 1),
  ('93482f16-bae1-4ba7-8880-a847e56e615d', 'Samuel', 'etapa_horas_promedio', '{"etapa":"sublimado"}', 'semanal', 2),
  -- Adriana y Jaqui (terminado)
  ('67e66575-02a6-4cd4-9695-571369048427', 'Adriana', 'remisiones_exactas_pct', '{}', 'semanal', 1),
  ('67e66575-02a6-4cd4-9695-571369048427', 'Adriana', 'etapa_completadas', '{"etapa":"terminado"}', 'semanal', 2),
  ('2eff0480-e0dd-4489-8e31-b6d8e5e4a0ec', 'Jaqui', 'remisiones_exactas_pct', '{}', 'semanal', 1),
  ('2eff0480-e0dd-4489-8e31-b6d8e5e4a0ec', 'Jaqui', 'etapa_completadas', '{"etapa":"terminado"}', 'semanal', 2),
  -- Juanis (captura de producción)
  ('29215d73-529e-42d2-85a6-54b05d2ee4a0', 'Juanis', 'captura_produccion_a_tiempo', '{}', 'semanal', 1),
  -- Alfredo (Frisa)
  ('4edb166b-e790-4f9b-90bb-cc76bb9b25de', 'Alfredo', 'frisa_skus_bajo_reorden', '{}', 'actual', 1),
  ('4edb166b-e790-4f9b-90bb-cc76bb9b25de', 'Alfredo', 'frisa_surtidos_vencidos_hoy', '{}', 'actual', 2)
),
operadoras as (
  select null::uuid as usuario_id, o.nombre as etiqueta_persona, k.codigo as kpi_codigo,
         jsonb_build_object('operadora_id', o.id) as parametros, 'semanal' as periodo,
         coalesce(o.numero_operadora, 999) * 10 + k.n as orden
    from public.prod_operadoras o
   cross join (values ('valor_generado_semana', 1), ('mejora_vs_4sem_pct', 2)) as k(codigo, n)
   where o.activo
),
todas as (
  select * from nuevas
  union all
  select * from operadoras
)
insert into public.kpi_asignaciones (usuario_id, etiqueta_persona, kpi_codigo, parametros, periodo, modo, orden)
select t.usuario_id, t.etiqueta_persona, t.kpi_codigo, t.parametros, t.periodo, 'observacion', t.orden
  from todas t
 where not exists (
   select 1 from public.kpi_asignaciones a
    where a.usuario_id is not distinct from t.usuario_id
      and a.kpi_codigo = t.kpi_codigo
      and a.parametros = t.parametros
 );

-- Comprobación (con 34 operadoras activas: 18 · 68 · 86)
select count(*) filter (where usuario_id is not null) as de_personas,
       count(*) filter (where usuario_id is null) as de_operadoras,
       count(*) as total
  from public.kpi_asignaciones;
