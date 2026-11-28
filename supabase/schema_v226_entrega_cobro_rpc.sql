-- =====================================================================
-- SALPER · V226 — Entrega con cobro (Fase 2: funciones)
--
-- Requiere V225 (anticipos.tipo/referencia, pedido_abonos.tipo/referencia,
-- orden_entrega_cobro). Solo funciones nuevas: NO toca entregar_orden (V160),
-- orden_totales ni pedido_totales. La app vieja sigue entregando igual.
--
--   cobro_lineas(orden)        renglones con la cantidad SURTIDA (o la pedida
--                              si no se capturó) × precio (+ extras V77).
--   cobro_calcular(orden)      interna: caso (sin cobro / cobro), total,
--                              pagos previos y resto; a nivel pedido si la
--                              orden está en un pedido (sin IVA, como V176).
--   orden_cobro(orden)         lo mismo, para la pantalla (fin.ver u orden.entregar).
--   entregar_orden_cobro(…)    entrega + pagos + condición en una sola transacción.
-- =====================================================================

-- ---------- Métodos de pago que acepta el cobro nuevo ----------
create or replace function public.cobro_metodo_valido(p text)
returns boolean language sql immutable as $$
  select coalesce(p, '') in ('efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito', 'cheque', 'deposito', 'otro');
$$;

-- ---------- Renglones con cantidad surtida ----------
create or replace function public.cobro_lineas(p_order_id uuid)
returns table(item_index int, size_index int, prenda text, talla text,
              cantidad_pedida numeric, cantidad_surtida numeric, cantidad numeric,
              precio_unitario numeric, importe numeric, venta_mostrador boolean, con_precio boolean)
language sql stable security definer set search_path = public as $$
  select c.item_index, c.size_index, c.prenda, c.talla,
         c.cantidad, s.surt, coalesce(s.surt, c.cantidad),
         case when c.venta_mostrador or c.precio_unitario is null then null
              else c.precio_unitario + c.extras_pieza end,
         case when c.venta_mostrador or c.precio_unitario is null then 0
              else round(coalesce(s.surt, c.cantidad) * (c.precio_unitario + c.extras_pieza), 2) end,
         c.venta_mostrador, c.con_precio
  from public.orden_lineas_calc(p_order_id) c
  left join lateral (
    select case when (o.items -> c.item_index -> 'sizes' -> c.size_index ->> 'cantidad_surtida') ~ '^[0-9]+(\.[0-9]+)?$'
                then (o.items -> c.item_index -> 'sizes' -> c.size_index ->> 'cantidad_surtida')::numeric end as surt
    from public.orders o where o.id = p_order_id
  ) s on true
  order by c.item_index, c.size_index;
$$;
revoke execute on function public.cobro_lineas(uuid) from public, anon;

-- ---------- Cálculo (interno, sin chequeo de permisos) ----------
create or replace function public.cobro_calcular(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_o public.orders; v_p public.pedidos; v_fact public.orden_facturacion;
  v_sin text := null; v_renglones jsonb; v_sub numeric := 0; v_base numeric; v_iva numeric := 0; v_total numeric;
  v_req boolean := false; v_inc boolean := true; v_razon text := null;
  v_pagos jsonb; v_pagado numeric := 0; v_sin_surtida int := 0; v_sin_precio int := 0;
  v_ordenes jsonb := '[]'::jsonb; v_n int := 1; v_bloqueo text := null; v_cobrables int := 0; v_lineas int := 0;
begin
  select * into v_o from public.orders where id = p_order_id;
  if v_o.id is null then return null; end if;
  if v_o.pedido_id is not null then
    select * into v_p from public.pedidos where id = v_o.pedido_id and deleted_at is null;
  end if;

  -- Renglones de ESTA orden (lo que se muestra en la tabla).
  select coalesce(jsonb_agg(jsonb_build_object(
           'item_index', l.item_index, 'size_index', l.size_index, 'prenda', l.prenda, 'talla', l.talla,
           'cantidad_pedida', l.cantidad_pedida, 'cantidad_surtida', l.cantidad_surtida, 'cantidad', l.cantidad,
           'precio_unitario', l.precio_unitario, 'importe', l.importe,
           'venta_mostrador', l.venta_mostrador, 'con_precio', l.con_precio)
           order by l.item_index, l.size_index), '[]'::jsonb),
         count(*), count(*) filter (where not l.venta_mostrador)
    into v_renglones, v_lineas, v_cobrables
  from public.cobro_lineas(p_order_id) l;

  -- Caso A: no lleva cobro.
  v_sin := case
    when v_o.order_type_key = 'venta_mostrador' then 'Venta de mostrador'
    when v_o.order_type_key = 'frisa' then 'Orden de Frisa'
    when v_o.client_id is not null and v_o.client_id = (select id from public.clientes where nombre_normalizado = 'salper') then 'Cliente Salper (stock)'
    when coalesce(v_o.atr_inventario, false)
      or (v_o.client_id is not null and v_o.client_id = public.atr_cliente_id()) then 'Orden de ATR'
    when v_p.id is not null and v_p.es_mostrador then 'Pedido de venta de mostrador'
    when v_lineas > 0 and v_cobrables = 0 then 'Venta de mostrador'
    else null end;

  -- Lo que hoy bloquea la entrega (precio / factura), mismo texto que entregar_orden.
  begin
    perform public.fin_validar_entrega(p_order_id);
  exception when others then
    v_bloqueo := sqlerrm;
  end;

  if v_p.id is null then
    -- Orden suelta: IVA como orden_totales.
    select * into v_fact from public.orden_facturacion f where f.order_id = p_order_id;
    v_req := coalesce(v_fact.requiere_factura, false);
    v_inc := coalesce(v_fact.precios_incluyen_iva, true);
    select coalesce(sum(l.importe), 0),
           count(*) filter (where not l.venta_mostrador and l.cantidad_surtida is null),
           count(*) filter (where not l.con_precio)
      into v_sub, v_sin_surtida, v_sin_precio
    from public.cobro_lineas(p_order_id) l;
    if v_req and v_inc then
      v_total := v_sub; v_base := round(v_sub / 1.16, 2); v_iva := v_total - v_base;
    elsif v_req then
      v_base := v_sub; v_iva := round(v_sub * 0.16, 2); v_total := v_base + v_iva;
    else
      v_base := v_sub; v_total := v_sub;
    end if;
    if v_req then
      v_razon := coalesce(
        (select r.razon_social from public.cliente_razones_sociales r where r.id = v_fact.razon_social_id),
        nullif(btrim(v_fact.fiscal_snapshot ->> 'razon_social'), ''));
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', a.id, 'origen', 'orden', 'tipo', a.tipo, 'monto', a.monto, 'metodo', a.metodo_pago,
             'referencia', a.referencia, 'fecha', a.created_at, 'recibido_por', a.recibido_por, 'nota', a.notas,
             'folio_orden', v_o.order_number) order by a.created_at), '[]'::jsonb),
           coalesce(sum(a.monto), 0)
      into v_pagos, v_pagado
    from public.anticipos a where a.order_id = p_order_id;
  else
    -- Orden en pedido: cuentas del pedido (sin IVA, como pedido_totales).
    with o as (
      select o.id, o.order_number, o.status,
             (select coalesce(sum(l.importe), 0) from public.cobro_lineas(o.id) l) as total,
             (select count(*) from public.cobro_lineas(o.id) l where not l.venta_mostrador and l.cantidad_surtida is null) as sin_surt,
             (select count(*) from public.cobro_lineas(o.id) l where not l.con_precio) as sin_precio
      from public.orders o
      where o.pedido_id = v_p.id and o.eliminada_en is null and o.cancelled_at is null
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'order_number', order_number, 'status', status,
                                                 'total', round(total, 2), 'lineas_sin_precio', sin_precio)
                              order by order_number), '[]'::jsonb),
           count(*), coalesce(sum(total), 0), coalesce(sum(sin_surt), 0), coalesce(sum(sin_precio), 0)
      into v_ordenes, v_n, v_sub, v_sin_surtida, v_sin_precio
    from o;
    v_base := v_sub; v_total := v_sub;
    v_req := v_p.requiere_factura;
    v_razon := case when v_p.requiere_factura then v_p.razon_social end;
    with pg as (
      select null::uuid as id, 'pedido'::text as origen, 'anticipo'::text as tipo, v_p.anticipo as monto,
             v_p.anticipo_metodo_pago as metodo, null::text as referencia, v_p.created_at as fecha,
             v_p.anticipo_recibido_por as recibido_por, 'Anticipo del pedido'::text as nota, null::text as folio_orden
       where coalesce(v_p.anticipo, 0) > 0
      union all
      select b.id, 'pedido', b.tipo, b.monto, b.metodo_pago, b.referencia, b.created_at, b.recibido_por, b.notas, null
        from public.pedido_abonos b where b.pedido_id = v_p.id
      union all
      select a.id, 'orden', a.tipo, a.monto, a.metodo_pago, a.referencia, a.created_at, a.recibido_por, a.notas, o.order_number::text
        from public.anticipos a join public.orders o on o.id = a.order_id
       where o.pedido_id = v_p.id and o.eliminada_en is null and o.cancelled_at is null
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'origen', origen, 'tipo', tipo, 'monto', monto, 'metodo', metodo,
                                                 'referencia', referencia, 'fecha', fecha, 'recibido_por', recibido_por,
                                                 'nota', nota, 'folio_orden', folio_orden) order by fecha), '[]'::jsonb),
           coalesce(sum(monto), 0)
      into v_pagos, v_pagado
    from pg;
  end if;

  v_total := round(v_total, 2);
  return jsonb_build_object(
    'order_id', v_o.id, 'order_number', v_o.order_number, 'status', v_o.status,
    'caso', case when v_sin is not null then 'sin_cobro' else 'cobro' end,
    'motivo_sin_cobro', v_sin,
    'renglones', v_renglones,
    'pedido', case when v_p.id is null then null
                   else jsonb_build_object('id', v_p.id, 'folio', v_p.folio, 'n_ordenes', v_n, 'ordenes', v_ordenes) end,
    'requiere_factura', v_req, 'precios_incluyen_iva', v_inc, 'razon_social', v_razon,
    'subtotal', v_base, 'iva', v_iva, 'total', v_total,
    'pagos', v_pagos, 'pagado', round(v_pagado, 2),
    'resto', round(v_total - v_pagado, 2),
    'lineas_sin_surtida', v_sin_surtida,
    'lineas_sin_precio', v_sin_precio,
    'total_incompleto', v_sin_precio > 0,
    'bloqueo', v_bloqueo,
    'entrega', (select to_jsonb(e) from public.orden_entrega_cobro e where e.order_id = p_order_id));
end; $$;
revoke execute on function public.cobro_calcular(uuid) from public, anon, authenticated;

-- ---------- Para la pantalla ----------
create or replace function public.orden_cobro(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.fin_puede_ver() or public.tiene_permiso('orden.entregar')) then
    raise exception 'No tienes permiso para ver el cobro de la orden.';
  end if;
  return public.cobro_calcular(p_order_id);
end; $$;
revoke execute on function public.orden_cobro(uuid) from public, anon;
grant execute on function public.orden_cobro(uuid) to authenticated;

-- ---------- Entregar con cobro ----------
-- p_condicion: 'sin_cobro' | 'liquidado' | 'credito'
-- p_pagos: [{ "metodo": "efectivo", "monto": 1250, "referencia": "…" }, …]
create or replace function public.entregar_orden_cobro(
  p_order_id uuid,
  p_condicion text,
  p_pagos jsonb default '[]'::jsonb,
  p_credito_fecha_limite date default null,
  p_credito_nota text default null,
  p_forzar boolean default false,
  p_motivo text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_c jsonb; v_resto numeric; v_suma numeric := 0; v_incompleto boolean; v_pedido uuid;
  v_pago jsonb; v_metodo text; v_monto numeric; v_ref text; v_tipo text;
  v_nombre text := coalesce((select nullif(btrim(full_name), '') from public.profiles where id = auth.uid()), 'Usuario');
  v_resumen text;
begin
  if not public.tiene_permiso('orden.entregar') then
    raise exception 'No tienes permiso para marcar órdenes como entregadas.';
  end if;
  if coalesce(p_condicion, '') not in ('sin_cobro', 'liquidado', 'credito') then
    raise exception 'Condición de entrega inválida.';
  end if;
  if exists (select 1 from public.orden_entrega_cobro where order_id = p_order_id) then
    raise exception 'Esta orden ya tiene registrada su entrega.';
  end if;
  v_c := public.cobro_calcular(p_order_id);
  if v_c is null then raise exception 'Orden no encontrada.'; end if;

  -- Pagos capturados.
  if p_pagos is null or jsonb_typeof(p_pagos) <> 'array' then p_pagos := '[]'::jsonb; end if;
  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    v_metodo := v_pago ->> 'metodo';
    if not public.cobro_metodo_valido(v_metodo) then
      raise exception 'Método de pago inválido: %', coalesce(v_metodo, '(vacío)');
    end if;
    if coalesce(v_pago ->> 'monto', '') !~ '^[0-9]+(\.[0-9]+)?$' or (v_pago ->> 'monto')::numeric <= 0 then
      raise exception 'Cada pago debe tener un monto mayor a cero.';
    end if;
    v_suma := v_suma + round((v_pago ->> 'monto')::numeric, 2);
  end loop;

  v_resto := (v_c ->> 'resto')::numeric;
  v_incompleto := (v_c ->> 'total_incompleto')::boolean or (v_c ->> 'bloqueo') is not null;
  v_pedido := nullif(v_c -> 'pedido' ->> 'id', '')::uuid;

  if p_condicion = 'sin_cobro' then
    if v_c ->> 'caso' <> 'sin_cobro' then
      raise exception 'Esta orden lleva cobro: elige Liquidar ahora o Entregar a crédito.';
    end if;
    if v_suma > 0 then raise exception 'Una entrega sin cobro no lleva pagos.'; end if;
  else
    if v_c ->> 'caso' = 'sin_cobro' then
      raise exception 'Esta orden no lleva cobro (%): entrégala sin cobro.', v_c ->> 'motivo_sin_cobro';
    end if;
    if p_condicion = 'liquidado' then
      if v_incompleto then
        raise exception 'Falta precio en la orden o el pedido: solo se puede entregar a crédito.';
      end if;
      if v_resto <= 0 and v_suma > 0 then
        raise exception 'La orden ya está pagada; no hace falta registrar pagos.';
      end if;
      if v_resto > 0 and v_suma < v_resto then
        raise exception 'Faltan % para liquidar. Regístralo como abono y entrega a crédito.', to_char(v_resto - v_suma, 'FM$999,999,990.00');
      end if;
      if v_resto > 0 and v_suma > v_resto then
        raise exception 'Los pagos suman más que el resto por cobrar (sobran %).', to_char(v_suma - v_resto, 'FM$999,999,990.00');
      end if;
    else -- crédito
      if not v_incompleto and v_resto <= 0 then
        raise exception 'La orden ya está pagada: confírmala como liquidada.';
      end if;
      if not v_incompleto and v_suma >= v_resto then
        raise exception 'El abono cubre todo el resto: usa Liquidar ahora.';
      end if;
    end if;
  end if;

  if (v_c ->> 'bloqueo') is not null and p_condicion <> 'credito' and v_c ->> 'caso' <> 'sin_cobro' then
    raise exception '%', v_c ->> 'bloqueo';
  end if;

  -- Entrega (permiso, candado de precio/factura, "de todos modos", estado e historial: V160).
  perform public.entregar_orden(p_order_id, coalesce(p_forzar, false), p_motivo);

  -- Pagos.
  v_tipo := case when p_condicion = 'liquidado' then 'liquidacion' else 'abono' end;
  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    v_monto := round((v_pago ->> 'monto')::numeric, 2);
    v_ref := nullif(btrim(coalesce(v_pago ->> 'referencia', '')), '');
    if v_pedido is not null then
      insert into public.pedido_abonos (pedido_id, monto, metodo_pago, recibido_por, notas, created_by, tipo, referencia)
      values (v_pedido, v_monto, v_pago ->> 'metodo', v_nombre,
              'Al entregar la orden ' || coalesce(v_c ->> 'order_number', ''), auth.uid(), v_tipo, v_ref);
    else
      insert into public.anticipos (order_id, monto, metodo_pago, recibido_por, notas, created_by, tipo, referencia)
      values (p_order_id, v_monto, v_pago ->> 'metodo', v_nombre, 'Al entregar', auth.uid(), v_tipo, v_ref);
    end if;
  end loop;

  insert into public.orden_entrega_cobro (order_id, condicion_entrega, credito_fecha_limite, credito_nota,
                                          total_al_entregar, resto_al_entregar, pedido_id,
                                          entregado_por, entregado_por_nombre, liquidado_en)
  values (p_order_id, p_condicion,
          case when p_condicion = 'credito' then p_credito_fecha_limite end,
          case when p_condicion = 'credito' then nullif(btrim(coalesce(p_credito_nota, '')), '') end,
          case when p_condicion <> 'sin_cobro' then (v_c ->> 'total')::numeric end,
          case when p_condicion <> 'sin_cobro' then greatest(v_resto - v_suma, 0) end, v_pedido,
          auth.uid(), v_nombre, case when p_condicion = 'liquidado' then now() end);

  -- Si se liquidó el pedido, sus otras órdenes entregadas a crédito quedan liquidadas.
  if p_condicion = 'liquidado' and v_pedido is not null then
    update public.orden_entrega_cobro e
       set condicion_entrega = 'liquidado', liquidado_en = now(), actualizado_en = now()
     where e.condicion_entrega = 'credito'
       and e.order_id in (select id from public.orders where pedido_id = v_pedido);
  end if;

  -- Nota en el historial de la orden.
  v_resumen := case p_condicion
    when 'sin_cobro' then 'Entregada sin cobro (' || coalesce(v_c ->> 'motivo_sin_cobro', '') || ')'
    when 'liquidado' then case when v_suma > 0 then 'Liquidada al entregar: ' || to_char(v_suma, 'FM$999,999,990.00')
                               else 'Entregada ya pagada' end
    else 'Entregada a crédito' || case when v_suma > 0 then ', abono ' || to_char(v_suma, 'FM$999,999,990.00') else '' end
         || case when p_credito_fecha_limite is not null then ', paga a más tardar ' || to_char(p_credito_fecha_limite, 'DD/MM/YYYY') else '' end
    end;
  update public.order_status_history h
     set notes = case when h.notes is null or h.notes = '' then v_resumen else h.notes || ' · ' || v_resumen end
   where h.id = (select id from public.order_status_history
                  where order_id = p_order_id and status = 'completado'
                  order by changed_at desc limit 1);

  return public.cobro_calcular(p_order_id);
end; $$;
revoke execute on function public.entregar_orden_cobro(uuid, text, jsonb, date, text, boolean, text) from public, anon;
grant execute on function public.entregar_orden_cobro(uuid, text, jsonb, date, text, boolean, text) to authenticated;

-- ---------- Comprobación (debe dar: 1 · 1 · false · false · true) ----------
select
  (select count(*) from pg_proc where proname = 'entregar_orden_cobro' and pronamespace = 'public'::regnamespace) as firmas_entregar,
  (select count(*) from pg_proc where proname = 'orden_cobro' and pronamespace = 'public'::regnamespace) as firmas_cobro,
  has_function_privilege('anon', 'public.entregar_orden_cobro(uuid,text,jsonb,date,text,boolean,text)', 'EXECUTE') as anon_entrega,
  has_function_privilege('authenticated', 'public.cobro_calcular(uuid)', 'EXECUTE') as auth_calcular,
  has_function_privilege('authenticated', 'public.orden_cobro(uuid)', 'EXECUTE') as auth_cobro;
