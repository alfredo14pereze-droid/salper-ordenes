-- =====================================================================
-- V233 — Recepción parcial (Frisa y ATR) + pasar camisas a nuevo ingreso (2026-12-21)
-- =====================================================================
-- Hoy una orden de taller entra a bodega completa, una sola vez y ya terminada.
-- Con esto:
--   · Frisa y ATR: "Recibir parcial" mete a bodega lo que ya está listo, aunque la
--     orden siga en el taller, las veces que haga falta. La orden sigue abierta con
--     lo que falta; "Subir a bodega" (al terminarla) mete el resto y la cierra.
--   · Frisa: pasar camisas de mezclilla normales a nuevo ingreso (−normal / +nuevo
--     ingreso, misma talla). Solo lo disponible: lo apartado no se toca.
-- No cambia existencias al aplicarse. Se puede correr dos veces.
-- Permisos: los mismos de subir a bodega (fr.bodega y atr.subir).
-- Requiere V187, V203, V205, V209, V211, V221, V224.
-- =====================================================================
begin;

do $$
begin
  if to_regprocedure('public.frisa_restock_soltar_orden(uuid, text)') is null
     or to_regprocedure('public.frisa_restock_cerrar_orden(uuid, text)') is null
     or to_regprocedure('public.frisa_apartado_clave(uuid, uuid)') is null
     or to_regclass('public.atr_subidas') is null then
    raise exception 'V233: falta una versión anterior. No se aplicó nada.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- FRISA 1) Lo ya recibido de una orden, por clave (sale de sus movimientos)
-- ---------------------------------------------------------------------
create or replace function public.frisa_restock_recibido(p_order_id uuid, p_producto uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(m.cantidad), 0)::integer from public.frisa_inv_movimientos m
  where m.order_id = p_order_id and m.tipo = 'ingreso_bodega'
    and (p_producto is null or m.producto_id = p_producto)
$$;
revoke execute on function public.frisa_restock_recibido(uuid, uuid) from public, anon, authenticated;

-- Piezas pedidas de una clave en su orden.
create or replace function public.frisa_restock_pedido(p_order_id uuid, p_producto uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when coalesce(sz->>'cantidad', '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then floor((sz->>'cantidad')::numeric) else 0 end), 0)::integer
  from public.orders o
  cross join lateral jsonb_array_elements(case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end) it
  cross join lateral jsonb_array_elements(case when jsonb_typeof(it->'sizes') = 'array' then it->'sizes' else '[]'::jsonb end) sz
  join public.frisa_clave_producto cp on cp.producto_frisa_id = o.producto_frisa_id
                                     and upper(btrim(cp.talla)) = upper(btrim(sz->>'talla'))
  where o.id = p_order_id and cp.producto_id = p_producto
$$;
revoke execute on function public.frisa_restock_pedido(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- FRISA 2) Recibir una parte. p_lineas: [{producto_id, cantidad}]
-- ---------------------------------------------------------------------
create or replace function public.frisa_restock_ingresar_parcial(p_order_id uuid, p_lineas jsonb, p_notas text default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_r public.frisa_restock_ordenes;
  v_o public.orders;
  v_nombre text := public.frisa_niveles_nombre_usuario();
  v_l jsonb;
  v_pid uuid;
  v_cant integer;
  v_clave text;
  v_talla text;
  v_faltan integer;
  v_total integer := 0;
begin
  if not public.tiene_permiso('fr.bodega') then
    raise exception 'No tienes permiso para subir a bodega.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('frisa_inventario'));
  select * into v_r from public.frisa_restock_ordenes where order_id = p_order_id for update;
  if not found then raise exception 'La orden no está en el restock.'; end if;
  if v_r.ingresado_en is not null then raise exception 'Esa orden ya se subió completa a bodega.'; end if;
  select * into v_o from public.orders where id = p_order_id;
  if v_o.cancelled_at is not null or v_o.eliminada_en is not null then
    raise exception 'La orden % está cancelada o eliminada.', v_o.order_number;
  end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' then raise exception 'Faltan las cantidades.'; end if;
  if (select count(*) <> count(distinct e->>'producto_id') from jsonb_array_elements(p_lineas) e) then
    raise exception 'Hay una clave repetida.';
  end if;
  for v_l in select * from jsonb_array_elements(p_lineas) loop
    v_pid := nullif(v_l->>'producto_id', '')::uuid;
    v_cant := coalesce((v_l->>'cantidad')::int, 0);
    if v_cant < 0 then raise exception 'Las cantidades no pueden ser negativas.'; end if;
    v_clave := null;
    select n.clave, cp.talla into v_clave, v_talla
    from public.frisa_clave_producto cp join public.frisa_productos_niveles n on n.id = cp.producto_id
    where cp.producto_id = v_pid and cp.producto_frisa_id = v_o.producto_frisa_id;
    if v_clave is null then raise exception 'Una de las claves no es del producto de la orden %.', v_o.order_number; end if;
    if v_cant > 0 then
      v_faltan := greatest(0, public.frisa_restock_pedido(p_order_id, v_pid) - public.frisa_restock_recibido(p_order_id, v_pid));
      if v_cant > v_faltan then
        raise exception 'De la talla % solo faltan % por recibir en la orden %.', v_talla, v_faltan, v_o.order_number;
      end if;
      insert into public.frisa_inv_movimientos (producto_id, clave, tipo, cantidad, order_id, referencia, notas, creado_por, creado_por_nombre)
      values (v_pid, v_clave, 'ingreso_bodega', v_cant, p_order_id,
              format('Orden de taller %s (parcial)', v_o.order_number), nullif(btrim(coalesce(p_notas, '')), ''), auth.uid(), v_nombre);
      v_total := v_total + v_cant;
    end if;
  end loop;
  if v_total = 0 then raise exception 'Escribe cuántas piezas se reciben.'; end if;
  return v_total;
end $$;
revoke execute on function public.frisa_restock_ingresar_parcial(uuid, jsonb, text) from public, anon;
grant execute on function public.frisa_restock_ingresar_parcial(uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- FRISA 3) Subir a bodega (la última): si hubo parciales, solo entra lo que falta
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.frisa_restock_ingresar(p_order_id uuid, p_lineas jsonb, p_notas text DEFAULT NULL::text)
 RETURNS frisa_restock_ordenes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_r public.frisa_restock_ordenes;
  v_o public.orders;
  v_nombre text := public.frisa_niveles_nombre_usuario();
  v_l jsonb;
  v_cant integer;
  v_clave text;
  v_total integer := 0;
  v_previas integer; -- V233: lo recibido en parciales
begin
  if not public.tiene_permiso('fr.bodega') then
    raise exception 'No tienes permiso para subir a bodega.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('frisa_inventario'));
  select * into v_r from public.frisa_restock_ordenes where order_id = p_order_id for update;
  if not found then raise exception 'La orden no está en el restock.'; end if;
  if v_r.ingresado_en is not null then raise exception 'Esa orden ya se subió a bodega.'; end if;
  select * into v_o from public.orders where id = p_order_id;
  if not public.frisa_orden_terminada(p_order_id) then
    raise exception 'La orden % todavía no está terminada.', v_o.order_number;
  end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' then raise exception 'Faltan las cantidades.'; end if;
  if (select count(*) <> count(distinct e->>'producto_id') from jsonb_array_elements(p_lineas) e) then
    raise exception 'Hay una clave repetida.';
  end if;
  v_previas := public.frisa_restock_recibido(p_order_id, null);
  for v_l in select * from jsonb_array_elements(p_lineas) loop
    v_cant := coalesce((v_l->>'cantidad')::int, 0);
    if v_cant < 0 then raise exception 'Las cantidades no pueden ser negativas.'; end if;
    select n.clave into v_clave
    from public.frisa_clave_producto cp join public.frisa_productos_niveles n on n.id = cp.producto_id
    where cp.producto_id = nullif(v_l->>'producto_id', '')::uuid and cp.producto_frisa_id = v_o.producto_frisa_id;
    if v_clave is null then raise exception 'Una de las claves no es del producto de la orden %.', v_o.order_number; end if;
    if v_cant > 0 then
      if v_previas > 0 and v_cant + public.frisa_restock_recibido(p_order_id, (v_l->>'producto_id')::uuid)
                           > public.frisa_restock_pedido(p_order_id, (v_l->>'producto_id')::uuid) then
        raise exception 'La orden % ya tiene recepciones parciales y con esto pasaría de lo pedido (%). Recarga la página y revisa lo que falta.', v_o.order_number, v_clave;
      end if;
      insert into public.frisa_inv_movimientos (producto_id, clave, tipo, cantidad, order_id, referencia, notas, creado_por, creado_por_nombre)
      values ((v_l->>'producto_id')::uuid, v_clave, 'ingreso_bodega', v_cant, p_order_id,
              format('Orden de taller %s', v_o.order_number), nullif(btrim(coalesce(p_notas, '')), ''), auth.uid(), v_nombre);
      v_total := v_total + v_cant;
    end if;
  end loop;
  if v_total = 0 and v_previas = 0 then raise exception 'No hay piezas para subir a bodega.'; end if;
  update public.frisa_restock_ordenes set ingresado_en = now(), ingresado_por_nombre = v_nombre,
         ingreso_notas = nullif(btrim(coalesce(p_notas, '')), '')
   where order_id = p_order_id returning * into v_r;
  perform public.frisa_restock_cerrar_orden(p_order_id, format('Subida a bodega de Frisa: %s pzas', v_total + v_previas));
  return v_r;
end $function$;

-- Quitar del restock: con parciales ya recibidas no se puede (se perdería lo que falta).
CREATE OR REPLACE FUNCTION public.frisa_restock_desligar(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_r public.frisa_restock_ordenes;
  v_o public.orders;
begin
  if not public.tiene_permiso('fr.ordenes') then
    raise exception 'No tienes permiso para quitar órdenes del restock.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('frisa_inventario'));
  select * into v_r from public.frisa_restock_ordenes where order_id = p_order_id for update;
  if not found then raise exception 'La orden no está en el restock.'; end if;
  if v_r.ingresado_en is not null then raise exception 'Esa orden ya se subió a bodega; corrige con un conteo.'; end if;
  select * into v_o from public.orders where id = p_order_id;
  if public.frisa_restock_recibido(p_order_id, null) > 0 then
    raise exception 'La orden % ya tiene piezas recibidas en bodega: no se puede quitar del restock.', v_o.order_number;
  end if;
  -- Regresa lo que se descontó al ligarla (neto de esa orden).
  insert into public.frisa_lisa_movimientos (lisa_id, tipo, cantidad, order_id, referencia, creado_por, creado_por_nombre)
  select m.lisa_id, 'devolucion', -sum(m.cantidad), p_order_id, format('Se quitó del restock la orden %s', v_o.order_number), auth.uid(), public.frisa_niveles_nombre_usuario()
  from public.frisa_lisa_movimientos m
  where m.order_id = p_order_id and m.tipo in ('consumo', 'devolucion')
  group by m.lisa_id
  having sum(m.cantidad) < 0;
  delete from public.frisa_restock_ordenes where order_id = p_order_id;
end $function$;

-- Borrar o cancelar: lo recibido se queda en bodega; al anaquel solo regresa la lisa
-- de lo que NO se recibió.
CREATE OR REPLACE FUNCTION public.frisa_restock_soltar_orden(p_order_id uuid, p_motivo text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_r public.frisa_restock_ordenes;
  v_o public.orders;
  v_n integer := 0;
begin
  select * into v_r from public.frisa_restock_ordenes where order_id = p_order_id for update;
  if not found or v_r.ingresado_en is not null then return 0; end if;
  select * into v_o from public.orders where id = p_order_id;
  insert into public.frisa_lisa_movimientos (lisa_id, tipo, cantidad, order_id, referencia, creado_por, creado_por_nombre)
  select m.lisa_id, 'devolucion', -sum(m.cantidad) - max(u.usadas), p_order_id, format('%s la orden %s', p_motivo, v_o.order_number),
         auth.uid(), public.frisa_niveles_nombre_usuario()
  from public.frisa_lisa_movimientos m
  cross join lateral (
    select coalesce(sum(i.cantidad), 0)::integer as usadas
    from public.frisa_inv_movimientos i
    join public.frisa_clave_producto cp on cp.producto_id = i.producto_id
    join public.frisa_producto_lisa pl on pl.producto_frisa_id = cp.producto_frisa_id
    join public.frisa_lisas li on lower(btrim(li.color)) = lower(btrim(pl.color)) and li.manga = pl.manga
                              and upper(btrim(li.talla)) = upper(btrim(cp.talla))
    where i.order_id = p_order_id and i.tipo = 'ingreso_bodega' and li.id = m.lisa_id
  ) u
  where m.order_id = p_order_id and m.tipo in ('consumo', 'devolucion')
  group by m.lisa_id
  having sum(m.cantidad) + max(u.usadas) < 0;
  get diagnostics v_n = row_count;
  delete from public.frisa_restock_ordenes where order_id = p_order_id;
  return v_n;
end $function$;

-- ---------------------------------------------------------------------
-- FRISA 4) Pasar camisas de mezclilla normales a nuevo ingreso
-- p_lineas: [{origen_id, destino_id, cantidad}] (claves de la misma talla)
-- ---------------------------------------------------------------------
create or replace function public.frisa_pasar_nuevo_ingreso(p_lineas jsonb, p_notas text default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_nombre text := public.frisa_niveles_nombre_usuario();
  v_notas text := nullif(btrim(coalesce(p_notas, '')), '');
  v_l jsonb;
  v_cant integer;
  v_par record;
  v_disp integer;
  v_total integer := 0;
begin
  if not public.tiene_permiso('fr.bodega') then
    raise exception 'No tienes permiso para mover el inventario de la bodega de Frisa.' using errcode = '42501';
  end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' then raise exception 'Faltan las cantidades.'; end if;
  perform pg_advisory_xact_lock(hashtext('frisa_inventario'));
  for v_l in select * from jsonb_array_elements(p_lineas) loop
    v_cant := coalesce((v_l->>'cantidad')::int, 0);
    if v_cant < 0 then raise exception 'Las cantidades no pueden ser negativas.'; end if;
    continue when v_cant = 0;
    select o.id as origen, o.clave as clave_origen, o.stock_actual as hay, d.id as destino, d.clave as clave_destino, co.talla
      into v_par
    from public.frisa_clave_producto co
    join public.productos_frisa po on po.id = co.producto_frisa_id and upper(btrim(po.codigo)) = 'FR-CAM-BAS'
    join public.frisa_productos_niveles o on o.id = co.producto_id
    join public.frisa_clave_producto cd on upper(btrim(cd.talla)) = upper(btrim(co.talla))
    join public.productos_frisa pd on pd.id = cd.producto_frisa_id and upper(btrim(pd.codigo)) = 'FR-CAM-NI'
    join public.frisa_productos_niveles d on d.id = cd.producto_id
    where co.producto_id = nullif(v_l->>'origen_id', '')::uuid and cd.producto_id = nullif(v_l->>'destino_id', '')::uuid;
    if not found then
      raise exception 'Solo se pasan camisas de mezclilla normales a nuevo ingreso, de la misma talla.';
    end if;
    v_disp := v_par.hay - public.frisa_apartado_clave(v_par.origen);
    if v_cant > v_disp then
      raise exception 'De la camisa normal talla % solo hay % disponibles (% en bodega, lo demás está apartado).', v_par.talla, greatest(0, v_disp), v_par.hay;
    end if;
    insert into public.frisa_inv_movimientos (producto_id, clave, tipo, cantidad, referencia, notas, creado_por, creado_por_nombre)
    values (v_par.origen, v_par.clave_origen, 'ajuste', -v_cant, format('Conversión: pasó a nuevo ingreso (%s)', v_par.clave_destino), v_notas, auth.uid(), v_nombre),
           (v_par.destino, v_par.clave_destino, 'ajuste', v_cant, format('Conversión: salió de camisa normal (%s)', v_par.clave_origen), v_notas, auth.uid(), v_nombre);
    v_total := v_total + v_cant;
  end loop;
  if v_total = 0 then raise exception 'Escribe cuántas camisas se modificaron.'; end if;
  return v_total;
end $$;
revoke execute on function public.frisa_pasar_nuevo_ingreso(jsonb, text) from public, anon;
grant execute on function public.frisa_pasar_nuevo_ingreso(jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- ATR 1) Recepciones parciales. Guardan producto y talla: son un hecho físico,
--        no cambian si después se corrige la orden o se reabre Terminado.
-- ---------------------------------------------------------------------
create table if not exists public.atr_parciales (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  recibido_en timestamptz not null default now(),
  usuario_id uuid,
  usuario_nombre text,
  notas text
);
create index if not exists atr_parciales_orden_idx on public.atr_parciales (order_id);
create table if not exists public.atr_parcial_lineas (
  parcial_id uuid not null references public.atr_parciales(id) on delete cascade,
  item_index integer not null,
  size_index integer not null,
  producto_id uuid not null references public.productos(id) on delete restrict,
  talla text not null,
  cantidad integer not null check (cantidad > 0),
  primary key (parcial_id, item_index, size_index)
);
alter table public.atr_parciales enable row level security;
alter table public.atr_parcial_lineas enable row level security;
revoke all on public.atr_parciales, public.atr_parcial_lineas from anon, authenticated;

-- Cada entrada de inventario dice de qué parcial salió (null = la subida final).
alter table public.atr_movimientos add column if not exists parcial_id uuid;
create unique index if not exists atr_mov_entrada_final_key
  on public.atr_movimientos (order_id, item_index, size_index)
  where tipo = 'entrada_produccion' and revertido_en is null and parcial_id is null;
create unique index if not exists atr_mov_entrada_parcial_key
  on public.atr_movimientos (parcial_id, item_index, size_index)
  where tipo = 'entrada_produccion' and revertido_en is null and parcial_id is not null;
-- El anterior solo dejaba una entrada por talla de la orden; lo reemplazan los dos de arriba.
drop index if exists public.atr_mov_entrada_vigente_key;

-- Renglones de ATR de una orden con lo ya recibido en parciales. Lo recibido se
-- reparte por producto y talla. surtida = null si no se ha capturado.
create or replace function public.atr_lineas_recibidas(p_order_id uuid)
returns table (item_index integer, size_index integer, producto_id uuid, producto text, color text, con_bolsa boolean,
               talla text, pedida integer, surtida integer, recibida integer)
language sql stable security definer set search_path = public as $$
  with l as (
    select (it.n - 1)::integer as ii, (sz.m - 1)::integer as si, p.id as pid, p.nombre, p.color as col,
           coalesce((p.especificaciones->>'bolsa')::boolean, false) as bolsa,
           public.atr_talla(sz.s->>'talla') as t,
           (case when coalesce(sz.s->>'cantidad', '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then floor((sz.s->>'cantidad')::numeric) else 0 end)::integer as ped,
           (case when jsonb_typeof(sz.s->'cantidad_surtida') = 'number' then floor((sz.s->>'cantidad_surtida')::numeric) end)::integer as sur
    from public.orders o
    cross join lateral jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) with ordinality it(i, n)
    join public.productos p on p.id::text = it.i->>'producto_id' and p.cliente_id = o.client_id
    cross join lateral jsonb_array_elements(coalesce(it.i->'sizes', '[]'::jsonb)) with ordinality sz(s, m)
    where o.id = p_order_id and coalesce(btrim(sz.s->>'talla'), '') <> ''
  ), r as (
    select pl.producto_id as pid, pl.talla as t, sum(pl.cantidad)::integer as q
    from public.atr_parciales pa join public.atr_parcial_lineas pl on pl.parcial_id = pa.id
    where pa.order_id = p_order_id group by 1, 2
  ), x as (
    select l.*, greatest(l.ped, coalesce(l.sur, 0)) as tope,
           coalesce(sum(greatest(l.ped, coalesce(l.sur, 0))) over (partition by l.pid, l.t order by l.ii, l.si
             rows between unbounded preceding and 1 preceding), 0) as antes
    from l
  )
  select x.ii, x.si, x.pid, x.nombre, x.col, x.bolsa, x.t, x.ped, x.sur,
         least(x.tope, greatest(0, coalesce(r.q, 0) - x.antes))::integer
  from x left join r on r.pid = x.pid and r.t = x.t
$$;
revoke execute on function public.atr_lineas_recibidas(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- ATR 2) El inventario se sincroniza con la subida final Y con las parciales
-- ---------------------------------------------------------------------
create or replace function public.atr_sincronizar_orden(p_order_id uuid, p_motivo text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_quien text := coalesce(public.atr_usuario_nombre(), 'Sistema') || ' (automático)';
  v_mov record;
begin
  if p_order_id is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('atr_movimientos'));

  for v_mov in
    select m.* from public.atr_movimientos m
    where m.order_id = p_order_id and m.tipo = 'entrada_produccion' and m.revertido_en is null
      and case when m.parcial_id is null then
        not exists (
          select 1 from public.atr_lineas_orden(p_order_id) d
          where d.item_index = m.item_index and d.size_index = m.size_index
            and d.producto_id = m.producto_id and d.talla = m.talla and d.cantidad = m.cantidad)
      else
        -- V233: una parcial solo se resta si la orden se elimina o deja de ser de ATR.
        not exists (
          select 1 from public.atr_parciales pa join public.orders o on o.id = pa.order_id
          where pa.id = m.parcial_id and o.eliminada_en is null and o.client_id = public.atr_cliente_id())
      end
  loop
    update public.atr_movimientos set revertido_en = now() where id = v_mov.id;
    insert into public.atr_movimientos
      (producto_id, talla, tipo, cantidad, order_id, item_index, size_index, revierte_id, nota, usuario_id, usuario_nombre, parcial_id)
    values
      (v_mov.producto_id, v_mov.talla, 'reversa_produccion', -v_mov.cantidad, p_order_id,
       v_mov.item_index, v_mov.size_index, v_mov.id, p_motivo, auth.uid(), v_quien, v_mov.parcial_id);
  end loop;

  insert into public.atr_movimientos
    (producto_id, talla, tipo, cantidad, order_id, item_index, size_index, usuario_id, usuario_nombre)
  select d.producto_id, d.talla, 'entrada_produccion', d.cantidad, p_order_id,
         d.item_index, d.size_index, auth.uid(), v_quien
  from public.atr_lineas_orden(p_order_id) d
  on conflict (order_id, item_index, size_index)
    where tipo = 'entrada_produccion' and revertido_en is null and parcial_id is null
  do nothing;

  insert into public.atr_movimientos
    (producto_id, talla, tipo, cantidad, order_id, item_index, size_index, nota, usuario_id, usuario_nombre, parcial_id)
  select pl.producto_id, pl.talla, 'entrada_produccion', pl.cantidad, p_order_id,
         pl.item_index, pl.size_index, 'Recepción parcial', auth.uid(), v_quien, pa.id
  from public.atr_parciales pa
  join public.atr_parcial_lineas pl on pl.parcial_id = pa.id
  join public.orders o on o.id = pa.order_id
  where pa.order_id = p_order_id and o.eliminada_en is null and o.client_id = public.atr_cliente_id()
  on conflict (parcial_id, item_index, size_index)
    where tipo = 'entrada_produccion' and revertido_en is null and parcial_id is not null
  do nothing;
end;
$$;
revoke execute on function public.atr_sincronizar_orden(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- ATR 3) Recibir una parte. p_lineas: [{item_index, size_index, cantidad}]
-- ---------------------------------------------------------------------
create or replace function public.atr_recibir_parcial(p_order_id uuid, p_lineas jsonb, p_notas text default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_o public.orders;
  v_id uuid;
  v_total integer;
  v_malo text;
begin
  if not public.tiene_permiso('atr.subir') then
    raise exception 'No tienes permiso para subir a bodega órdenes de ATR.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('atr_movimientos'));
  select * into v_o from public.orders where id = p_order_id for update;
  if v_o.id is null or v_o.client_id is distinct from public.atr_cliente_id() then
    raise exception 'Esa orden no es de ATR.';
  end if;
  if v_o.eliminada_en is not null or v_o.cancelled_at is not null then
    raise exception 'La orden % está cancelada o eliminada.', v_o.order_number;
  end if;
  if exists (select 1 from public.atr_subidas where order_id = v_o.id) then
    raise exception 'La orden % ya se subió completa a bodega.', v_o.order_number;
  end if;
  if jsonb_typeof(coalesce(p_lineas, 'null'::jsonb)) <> 'array' then raise exception 'Formato de líneas inválido.'; end if;
  if exists (select 1 from jsonb_array_elements(p_lineas) l where coalesce(l->>'cantidad', '') !~ '^[0-9]{1,6}$') then
    raise exception 'Las cantidades deben ser números enteros.';
  end if;
  if (select count(*) <> count(distinct (l->>'item_index') || '/' || (l->>'size_index')) from jsonb_array_elements(p_lineas) l) then
    raise exception 'Hay líneas repetidas.';
  end if;
  select string_agg(coalesce(r.producto || ' talla ' || r.talla || ': faltan ' || greatest(0, greatest(r.pedida, coalesce(r.surtida, 0)) - r.recibida), 'un renglón que no es de ATR'), '; ')
    into v_malo
  from jsonb_array_elements(p_lineas) l
  left join public.atr_lineas_recibidas(v_o.id) r
    on r.item_index::text = l->>'item_index' and r.size_index::text = l->>'size_index'
  where (l->>'cantidad')::integer > 0
    and (r.producto_id is null or (l->>'cantidad')::integer > greatest(r.pedida, coalesce(r.surtida, 0)) - r.recibida);
  if v_malo is not null then raise exception 'No se puede recibir más de lo que falta (%).', v_malo; end if;

  select coalesce(sum((l->>'cantidad')::integer), 0) into v_total from jsonb_array_elements(p_lineas) l;
  if v_total <= 0 then raise exception 'Escribe cuántas piezas se reciben.'; end if;

  insert into public.atr_parciales (order_id, usuario_id, usuario_nombre, notas)
  values (v_o.id, auth.uid(), public.atr_usuario_nombre(), nullif(btrim(coalesce(p_notas, '')), ''))
  returning id into v_id;
  insert into public.atr_parcial_lineas (parcial_id, item_index, size_index, producto_id, talla, cantidad)
  select v_id, r.item_index, r.size_index, r.producto_id, r.talla, (l->>'cantidad')::integer
  from jsonb_array_elements(p_lineas) l
  join public.atr_lineas_recibidas(v_o.id) r
    on r.item_index::text = l->>'item_index' and r.size_index::text = l->>'size_index'
  where (l->>'cantidad')::integer > 0;

  perform public.atr_sincronizar_orden(v_o.id, null);
  update public.atr_movimientos set usuario_nombre = public.atr_usuario_nombre()
   where parcial_id = v_id and tipo = 'entrada_produccion' and revertido_en is null;
  return v_total;
end;
$$;
revoke execute on function public.atr_recibir_parcial(uuid, jsonb, text) from public, anon;
grant execute on function public.atr_recibir_parcial(uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- ATR 4) Subir a bodega (la última): si hubo parciales, solo entra lo que falta
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.atr_subir_orden(p_order_id uuid, p_lineas jsonb, p_notas text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_o public.orders;
  v_total integer;
  v_malo text;
  v_previas integer; -- V233: lo recibido en parciales
begin
  if not public.tiene_permiso('atr.subir') then
    raise exception 'No tienes permiso para subir a bodega órdenes de ATR.';
  end if;
  perform pg_advisory_xact_lock(hashtext('atr_movimientos'));

  select * into v_o from public.orders where id = p_order_id;
  if v_o.id is null or v_o.client_id is distinct from public.atr_cliente_id() then
    raise exception 'Esa orden no es de ATR.';
  end if;
  if v_o.eliminada_en is not null then raise exception 'La orden % está eliminada.', v_o.order_number; end if;
  if not exists (select 1 from public.orden_etapas e
                 where e.order_id = v_o.id and e.etapa = 'terminado' and e.estado = 'completado') then
    raise exception 'La orden % todavía no completa Terminado.', v_o.order_number;
  end if;
  if exists (select 1 from public.atr_subidas where order_id = v_o.id) then
    raise exception 'La orden % ya se subió a bodega.', v_o.order_number;
  end if;
  if jsonb_typeof(coalesce(p_lineas, 'null'::jsonb)) <> 'array' then
    raise exception 'Formato de líneas inválido.';
  end if;

  -- Cada línea: entero >= 0 y que sea una bata de ATR de esta orden.
  select string_agg(coalesce(l->>'item_index', '?') || '/' || coalesce(l->>'size_index', '?'), ', ') into v_malo
  from jsonb_array_elements(p_lineas) l
  where coalesce(l->>'cantidad', '') !~ '^[0-9]+$'
     or not exists (
       select 1
       from jsonb_array_elements(coalesce(v_o.items, '[]'::jsonb)) with ordinality it(i, n)
       join public.productos p on p.id::text = it.i->>'producto_id' and p.cliente_id = v_o.client_id
       cross join lateral jsonb_array_elements(coalesce(it.i->'sizes', '[]'::jsonb)) with ordinality sz(s, m)
       where (it.n - 1)::text = l->>'item_index' and (sz.m - 1)::text = l->>'size_index'
         and coalesce(btrim(sz.s->>'talla'), '') <> '');
  if v_malo is not null then
    raise exception 'Hay líneas que no son batas de ATR de la orden o con cantidad inválida (%).', v_malo;
  end if;
  if (select count(*) from jsonb_array_elements(p_lineas) l) <>
     (select count(distinct (l->>'item_index') || '/' || (l->>'size_index')) from jsonb_array_elements(p_lineas) l) then
    raise exception 'Hay líneas repetidas.';
  end if;

  select coalesce(sum((l->>'cantidad')::integer), 0) into v_total from jsonb_array_elements(p_lineas) l;
  select coalesce(sum(pl.cantidad), 0) into v_previas
  from public.atr_parciales pa join public.atr_parcial_lineas pl on pl.parcial_id = pa.id where pa.order_id = v_o.id;
  if v_previas > 0 and exists (
    select 1 from jsonb_array_elements(p_lineas) l
    join public.atr_lineas_recibidas(v_o.id) r
      on r.item_index::text = l->>'item_index' and r.size_index::text = l->>'size_index'
    where r.recibida > 0 and (l->>'cantidad')::integer > 0
      and r.recibida + (l->>'cantidad')::integer > greatest(r.pedida, coalesce(r.surtida, 0))) then
    raise exception 'La orden % ya tiene recepciones parciales y con esto pasaría de lo pedido. Recarga la página y revisa lo que falta.', v_o.order_number;
  end if;
  if v_total <= 0 and v_previas = 0 then raise exception 'Captura cuántas batas se subieron.'; end if;

  insert into public.atr_subidas (order_id, usuario_id, usuario_nombre, notas)
  values (v_o.id, auth.uid(), public.atr_usuario_nombre(), nullif(btrim(coalesce(p_notas, '')), ''));
  insert into public.atr_subida_lineas (order_id, item_index, size_index, cantidad)
  select v_o.id, (l->>'item_index')::integer, (l->>'size_index')::integer, (l->>'cantidad')::integer
  from jsonb_array_elements(p_lineas) l;

  perform public.atr_sincronizar_orden(v_o.id, null);
  -- En el historial: quién subió (no "automático").
  update public.atr_movimientos
     set usuario_nombre = public.atr_usuario_nombre(),
         nota = coalesce(nota, 'Subido a bodega')
   where order_id = v_o.id and tipo = 'entrada_produccion' and revertido_en is null and parcial_id is null and creado_en >= now();
  return v_total;
end;
$function$;

-- Por subir: cada renglón trae además lo ya recibido.
CREATE OR REPLACE FUNCTION public.atr_por_subir()
 RETURNS TABLE(order_id uuid, order_number text, requested_delivery_date date, terminado_en timestamp with time zone, piezas integer, lineas jsonb, prendas_sin_ligar integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.id, o.order_number, o.requested_delivery_date,
         (select max(e.estado_cambiado_en) from public.orden_etapas e where e.order_id = o.id and e.etapa = 'terminado'),
         coalesce((select sum((l->>'surtida')::integer) from jsonb_array_elements(x.lineas) l), 0)::integer,
         x.lineas,
         (select count(*) from jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) it(i)
          where not exists (select 1 from public.productos p
                            where p.id::text = it.i->>'producto_id' and p.cliente_id = o.client_id))::integer
  from public.orders o
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object(
             'item_index', r.item_index, 'size_index', r.size_index,
             'producto_id', r.producto_id, 'producto', r.producto, 'color', r.color, 'con_bolsa', r.con_bolsa,
             'talla', r.talla, 'pedida', r.pedida, 'surtida', coalesce(r.surtida, 0), 'recibida', r.recibida)
           order by r.item_index, r.size_index), '[]'::jsonb) as lineas
    from public.atr_lineas_recibidas(o.id) r
  ) x
  where o.client_id = public.atr_cliente_id()
    and o.eliminada_en is null
    and exists (select 1 from public.orden_etapas e
                where e.order_id = o.id and e.etapa = 'terminado' and e.estado = 'completado')
    and not exists (select 1 from public.atr_subidas s where s.order_id = o.id)
    and (public.tiene_permiso('atr.ver') or public.tiene_permiso('atr.subir'))
  order by 4 nulls last, o.order_number
$function$;

-- Órdenes de ATR en el taller (sin terminar) con sus renglones, para recibir parcial.
-- Con p_order_id: solo esa, esté o no terminada.
create or replace function public.atr_en_taller(p_order_id uuid default null)
returns table (order_id uuid, order_number text, requested_delivery_date date, terminado boolean, lineas jsonb)
language sql stable security definer set search_path = public as $$
  select o.id, o.order_number, o.requested_delivery_date, t.term, x.lineas
  from public.orders o
  cross join lateral (select exists (select 1 from public.orden_etapas e
                       where e.order_id = o.id and e.etapa = 'terminado' and e.estado = 'completado') as term) t
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
             'item_index', r.item_index, 'size_index', r.size_index,
             'producto_id', r.producto_id, 'producto', r.producto, 'color', r.color, 'con_bolsa', r.con_bolsa,
             'talla', r.talla, 'pedida', r.pedida, 'surtida', coalesce(r.surtida, 0), 'recibida', r.recibida)
           order by r.item_index, r.size_index) as lineas
    from public.atr_lineas_recibidas(o.id) r
  ) x
  where o.client_id = public.atr_cliente_id()
    and o.eliminada_en is null and o.cancelled_at is null
    and (o.id = p_order_id or (p_order_id is null and not t.term))
    and not exists (select 1 from public.atr_subidas s where s.order_id = o.id)
    and x.lineas is not null
    and (public.tiene_permiso('atr.ver') or public.tiene_permiso('atr.subir'))
  order by o.requested_delivery_date nulls last, o.order_number
$$;
revoke execute on function public.atr_en_taller(uuid) from public, anon;
grant execute on function public.atr_en_taller(uuid) to authenticated;

-- Etiqueta de la orden y "subidas recientes" cuentan también las parciales.
CREATE OR REPLACE FUNCTION public.atr_subida_orden(p_order_id uuid)
 RETURNS TABLE(es_atr boolean, terminado boolean, subida boolean, subido_en timestamp with time zone, usuario_nombre text, piezas integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.client_id is not distinct from public.atr_cliente_id(),
         exists (select 1 from public.orden_etapas e
                 where e.order_id = o.id and e.etapa = 'terminado' and e.estado = 'completado'),
         s.order_id is not null, s.subido_en, s.usuario_nombre,
         coalesce((select sum(l.cantidad) from public.atr_subida_lineas l where l.order_id = o.id), 0)::integer
         + coalesce((select sum(pl.cantidad) from public.atr_parciales pa
                     join public.atr_parcial_lineas pl on pl.parcial_id = pa.id where pa.order_id = o.id), 0)::integer
  from public.orders o
  left join public.atr_subidas s on s.order_id = o.id
  where o.id = p_order_id and auth.uid() is not null
$function$;
CREATE OR REPLACE FUNCTION public.atr_subidas_recientes(p_dias integer DEFAULT 15)
 RETURNS TABLE(order_id uuid, order_number text, subido_en timestamp with time zone, usuario_nombre text, piezas integer, notas text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.order_id, o.order_number, s.subido_en, s.usuario_nombre,
         coalesce((select sum(l.cantidad) from public.atr_subida_lineas l where l.order_id = s.order_id), 0)::integer,
         s.notas
  from public.atr_subidas s
  join public.orders o on o.id = s.order_id
  where s.subido_en >= now() - make_interval(days => greatest(1, coalesce(p_dias, 15)))
    and (public.tiene_permiso('atr.ver') or public.tiene_permiso('atr.subir'))
  union all
  select pa.order_id, o.order_number, pa.recibido_en, pa.usuario_nombre,
         coalesce((select sum(pl.cantidad) from public.atr_parcial_lineas pl where pl.parcial_id = pa.id), 0)::integer,
         concat_ws(' · ', 'Parcial', pa.notas)
  from public.atr_parciales pa
  join public.orders o on o.id = pa.order_id
  where pa.recibido_en >= now() - make_interval(days => greatest(1, coalesce(p_dias, 15)))
    and o.eliminada_en is null
    and (public.tiene_permiso('atr.ver') or public.tiene_permiso('atr.subir'))
  order by 3 desc
$function$;

-- Qué nos falta: "En taller" cuenta solo lo que falta por recibir.
CREATE OR REPLACE FUNCTION public.atr_faltantes()
 RETURNS TABLE(producto_id uuid, producto text, color text, con_bolsa boolean, talla text, pendiente integer, existencia integer, en_taller integer, faltante integer, en_taller_ordenes jsonb, apartado integer, disponible integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with pend as (
    select l.producto_id, l.talla,
           sum(greatest(0, l.cantidad_pedida - public.atr_linea_entregado(l.id) - public.atr_linea_apartado(l.id)))::integer as pendiente
    from public.atr_oc_lineas l
    join public.atr_ordenes_compra o on o.id = l.oc_id
    where o.estado in ('abierta', 'parcial')
    group by 1, 2
  ), exist as (
    select m.producto_id, m.talla, sum(m.cantidad)::integer as existencia
    from public.atr_movimientos m group by 1, 2
  ), taller_lineas as (
    -- V224: hasta que se sube a bodega. Ya terminada cuenta lo surtido.
    -- V233: menos lo que ya se recibió en parciales (eso ya está en la existencia).
    select r.producto_id, r.talla, o.id as order_id, o.order_number, c.q as cantidad, t.term as por_subir
    from public.orders o
    cross join lateral (select exists (select 1 from public.orden_etapas e
                         where e.order_id = o.id and e.etapa = 'terminado' and e.estado = 'completado') as term) t
    cross join lateral public.atr_lineas_recibidas(o.id) r
    cross join lateral (select (case when t.term then coalesce(r.surtida, r.pedida) else r.pedida end) - r.recibida as q) c
    where o.client_id = public.atr_cliente_id()
      and o.eliminada_en is null
      and not exists (select 1 from public.atr_subidas su where su.order_id = o.id)
      and c.q > 0
  ), taller as (
    select producto_id, talla, sum(cantidad)::integer as en_taller,
           jsonb_agg(jsonb_build_object('order_id', order_id, 'order_number', order_number, 'cantidad', cantidad,
                                        'por_subir', por_subir)
                     order by order_number) as ordenes
    from taller_lineas group by 1, 2
  )
  select pd.producto_id, p.nombre, p.color,
         coalesce((p.especificaciones->>'bolsa')::boolean, false),
         pd.talla, pd.pendiente,
         coalesce(e.existencia, 0),
         coalesce(t.en_taller, 0),
         greatest(0, pd.pendiente - greatest(0, coalesce(e.existencia, 0) - x.apa) - coalesce(t.en_taller, 0)),
         coalesce(t.ordenes, '[]'::jsonb),
         x.apa,
         coalesce(e.existencia, 0) - x.apa
  from pend pd
  join public.productos p on p.id = pd.producto_id
  left join exist e on e.producto_id = pd.producto_id and e.talla = pd.talla
  left join taller t on t.producto_id = pd.producto_id and t.talla = pd.talla
  cross join lateral (select public.atr_apartado_bt(pd.producto_id, pd.talla) as apa) x
  where pd.pendiente > 0 and public.tiene_permiso('atr.ver')
  order by p.nombre, array_position(array['XS','S','M','L','XL','2XL','3XL','4XL','5XL'], pd.talla), pd.talla
$function$;

-- ---------------------------------------------------------------------
-- MANUALES (solo si siguen como estaban)
-- ---------------------------------------------------------------------
update public.manuales set contenido = replace(contenido, $m$> Todo lo que confirmas cambia el inventario. Escribe siempre lo que **llegó de verdad**.$m$, $m$> Todo lo que confirmas cambia el inventario. Escribe siempre lo que **llegó de verdad**.

## Recibir una parte (la orden todavía no termina)

Cuando ya hay piezas listas y se necesitan, no hay que esperar a que termine toda la orden:

1. En **Restock → Órdenes de taller**, en "Órdenes de taller en proceso", toca **Recibir parcial** en la orden.
2. Escribe **solo las piezas que ya están en bodega**, por talla. A un lado dice cuántas faltan.
3. Toca **Recibir … pzas**. Se suman al inventario y ya se pueden surtir. **La orden sigue abierta** con lo que falta.
4. Se puede repetir las veces que haga falta. Al terminar la orden, **Subir a bodega** trae solo lo que falta y la cierra.

> Una orden con piezas ya recibidas no se puede quitar del restock. Si se cancela, lo recibido se queda en bodega.

## Pasar camisas de mezclilla normales a nuevo ingreso

Cuando falta camisa de nuevo ingreso y a una normal se le pone el logotipo:

1. En **Restock → Órdenes de taller**, toca **Pasar camisas a nuevo ingreso**.
2. Escribe cuántas se modificaron de cada talla. Solo deja usar las **disponibles** (las apartadas ya son de otra orden).
3. Toca **Pasar … camisas**. Bajan de la normal y suben en nuevo ingreso, en la misma talla.

> Si las camisas modificadas venían de una orden normal que sigue en el taller, primero dale **Recibir parcial** a esa orden y después pásalas a nuevo ingreso.$m$)
 where titulo = 'Cómo subir a bodega lo que terminó el taller' and eliminado_en is null
   and contenido like '%lo que **llegó de verdad**.%' and contenido not like '%Recibir una parte%';
update public.manuales set contenido = replace(contenido, $m$| Llega un pedido de pantalón (o bata, bolsa) |$m$, $m$| Llega una parte de una orden que sigue en el taller | Restock → Órdenes de taller → En proceso → **Recibir parcial** | **Sube** el real | Jackie o Adriana |
| A una camisa normal se le pone el logo de nuevo ingreso | Restock → Órdenes de taller → **Pasar camisas a nuevo ingreso** | **Baja** la normal y **sube** nuevo ingreso | Jackie o Adriana |
| Llega un pedido de pantalón (o bata, bolsa) |$m$)
 where clave = 'frisa-niveles' and eliminado_en is null
   and contenido like '%| Llega un pedido de pantalón (o bata, bolsa) |%' and contenido not like '%Recibir parcial%';
update public.manuales set contenido = replace(contenido, $m$> Mientras no se sube, la orden sigue contando en **En taller** de Qué nos falta$m$, $m$**Si ya hay piezas listas y la orden todavía no termina**, se recibe una parte:

1. En **ATR → Por subir**, en "En el taller", toca **Recibir parcial** en la orden (también está dentro de la orden).
2. Escribe solo las piezas que ya están en bodega. A un lado dice cuántas faltan.
3. Dale **Recibir N piezas**: entran al inventario y ya se pueden surtir. La orden sigue abierta con lo que falta.
4. Se puede repetir. Al terminar la orden, **Subir a bodega** trae solo lo que falta.

> Lo recibido en parcial se queda en el inventario aunque se reabra Terminado; solo se resta si se elimina la orden.

> Mientras no se sube, la orden sigue contando en **En taller** de Qué nos falta$m$)
 where clave = 'atr' and eliminado_en is null
   and contenido like '%> Mientras no se sube, la orden sigue contando en **En taller** de Qué nos falta%' and contenido not like '%Recibir parcial%';

commit;

-- Comprobación. Debe dar: 4 · 2 · 0 · true · true · true · true
select
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('frisa_restock_ingresar_parcial', 'frisa_pasar_nuevo_ingreso', 'atr_recibir_parcial', 'atr_en_taller')) as funciones,
  (select count(*) from pg_indexes where schemaname = 'public'
     and indexname in ('atr_mov_entrada_final_key', 'atr_mov_entrada_parcial_key')) as indices,
  (select count(*) from public.atr_parciales) as parciales_atr,
  (select not has_function_privilege('anon', 'public.atr_recibir_parcial(uuid, jsonb, text)', 'execute')
      and not has_function_privilege('anon', 'public.frisa_restock_ingresar_parcial(uuid, jsonb, text)', 'execute')
      and not has_function_privilege('anon', 'public.frisa_pasar_nuevo_ingreso(jsonb, text)', 'execute')) as sin_publico,
  (select bool_and(contenido like '%Recibir una parte%') from public.manuales where titulo = 'Cómo subir a bodega lo que terminó el taller' and eliminado_en is null) as manual_frisa,
  (select bool_and(contenido like '%Recibir parcial%') from public.manuales where clave = 'frisa-niveles' and eliminado_en is null) as manual_inventario,
  (select bool_and(contenido like '%Recibir parcial%') from public.manuales where clave = 'atr' and eliminado_en is null) as manual_atr;
