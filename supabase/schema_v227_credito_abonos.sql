-- =====================================================================
-- SALPER · V227 — Entrega con cobro (Fase 3: crédito)
--
-- Requiere V225 + V226. Solo funciones y dos triggers nuevos.
--   creditos_pendientes()        órdenes entregadas a crédito con saldo > 0
--                                (para la etiqueta "Crédito · $X pendiente").
--   registrar_abono_cobro(…)     abono a una orden entregada a crédito (va al
--                                pedido si la orden está en uno).
--   cobro_revisar_liquidado(…)   interna: si el saldo llegó a $0, la orden (o
--                                las del pedido) pasan a 'liquidado'.
--   Triggers en anticipos y pedido_abonos: cualquier pago (también los de la
--   tarjeta Pagos o del pedido) revisa si ya se liquidó el crédito.
-- =====================================================================

-- ---------- Revisar si ya se liquidó ----------
create or replace function public.cobro_revisar_liquidado(p_order_id uuid default null, p_pedido_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_c jsonb;
begin
  for v_id in
    select e.order_id from public.orden_entrega_cobro e join public.orders o on o.id = e.order_id
     where e.condicion_entrega = 'credito'
       and ((p_order_id is not null and o.id = p_order_id) or (p_pedido_id is not null and o.pedido_id = p_pedido_id))
  loop
    v_c := public.cobro_calcular(v_id);
    if v_c is not null and (v_c ->> 'resto')::numeric <= 0
       and not (v_c ->> 'total_incompleto')::boolean and (v_c ->> 'bloqueo') is null then
      update public.orden_entrega_cobro
         set condicion_entrega = 'liquidado', liquidado_en = now(), actualizado_en = now()
       where order_id = v_id;
      insert into public.order_status_history (order_id, status, notes, changed_by)
      select v_id, o.status, 'Crédito liquidado: saldo en $0.00', auth.uid() from public.orders o where o.id = v_id;
    end if;
  end loop;
end; $$;
revoke execute on function public.cobro_revisar_liquidado(uuid, uuid) from public, anon, authenticated;

create or replace function public.cobro_pago_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'anticipos' then
    perform public.cobro_revisar_liquidado(new.order_id, (select pedido_id from public.orders where id = new.order_id));
  else
    perform public.cobro_revisar_liquidado(null, new.pedido_id);
  end if;
  return null;
end; $$;
revoke execute on function public.cobro_pago_trg() from public, anon, authenticated;

drop trigger if exists anticipos_cobro_trg on public.anticipos;
create trigger anticipos_cobro_trg after insert on public.anticipos
  for each row execute function public.cobro_pago_trg();
drop trigger if exists pedido_abonos_cobro_trg on public.pedido_abonos;
create trigger pedido_abonos_cobro_trg after insert on public.pedido_abonos
  for each row execute function public.cobro_pago_trg();

-- ---------- Créditos con saldo (para las etiquetas) ----------
create or replace function public.creditos_pendientes()
returns table(order_id uuid, saldo numeric, credito_fecha_limite date, vencida boolean, pedido_folio text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.fin_puede_ver() then return; end if;  -- sin permiso: vacío (no error)
  return query
    select x.order_id, x.saldo, x.credito_fecha_limite,
           x.credito_fecha_limite is not null and x.credito_fecha_limite < current_date,
           x.pedido_folio
    from (
      select e.order_id, (c ->> 'resto')::numeric as saldo, e.credito_fecha_limite, c -> 'pedido' ->> 'folio' as pedido_folio
        from public.orden_entrega_cobro e
        cross join lateral public.cobro_calcular(e.order_id) c
       where e.condicion_entrega = 'credito'
    ) x
    where x.saldo > 0;
end; $$;
revoke execute on function public.creditos_pendientes() from public, anon;
grant execute on function public.creditos_pendientes() to authenticated;

-- ---------- Registrar abono a un crédito ----------
-- Mismos roles que hoy registran anticipos (create_anticipo).
create or replace function public.registrar_abono_cobro(p_order_id uuid, p_pagos jsonb, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_c jsonb; v_e public.orden_entrega_cobro; v_pago jsonb; v_metodo text; v_suma numeric := 0; v_pedido uuid; v_resto numeric;
  v_nombre text := coalesce((select nullif(btrim(full_name), '') from public.profiles where id = auth.uid()), 'Usuario');
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  if coalesce(public.current_user_role(), '') not in ('ventas', 'contabilidad', 'admin_tienda', 'admin_general') then
    raise exception 'No tienes permiso para registrar abonos.';
  end if;
  select * into v_e from public.orden_entrega_cobro where order_id = p_order_id for update;
  if v_e.order_id is null or v_e.condicion_entrega <> 'credito' then
    raise exception 'Esta orden no está entregada a crédito.';
  end if;
  v_c := public.cobro_calcular(p_order_id);
  v_resto := (v_c ->> 'resto')::numeric;
  v_pedido := nullif(v_c -> 'pedido' ->> 'id', '')::uuid;

  if p_pagos is null or jsonb_typeof(p_pagos) <> 'array' or jsonb_array_length(p_pagos) = 0 then
    raise exception 'Agrega al menos un pago.';
  end if;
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
  if not (v_c ->> 'total_incompleto')::boolean and (v_c ->> 'bloqueo') is null and v_suma > v_resto then
    raise exception 'El abono es mayor que el saldo (sobran %).', to_char(v_suma - v_resto, 'FM$999,999,990.00');
  end if;

  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    if v_pedido is not null then
      insert into public.pedido_abonos (pedido_id, monto, metodo_pago, recibido_por, notas, created_by, tipo, referencia)
      values (v_pedido, round((v_pago ->> 'monto')::numeric, 2), v_pago ->> 'metodo', v_nombre,
              coalesce(v_nota, 'Abono al crédito de la orden ' || coalesce(v_c ->> 'order_number', '')), auth.uid(), 'abono',
              nullif(btrim(coalesce(v_pago ->> 'referencia', '')), ''));
    else
      insert into public.anticipos (order_id, monto, metodo_pago, recibido_por, notas, created_by, tipo, referencia)
      values (p_order_id, round((v_pago ->> 'monto')::numeric, 2), v_pago ->> 'metodo', v_nombre,
              coalesce(v_nota, 'Abono al crédito'), auth.uid(), 'abono',
              nullif(btrim(coalesce(v_pago ->> 'referencia', '')), ''));
    end if;
  end loop;
  -- Los triggers ya revisaron si quedó liquidada.
  return public.cobro_calcular(p_order_id);
end; $$;
revoke execute on function public.registrar_abono_cobro(uuid, jsonb, text) from public, anon;
grant execute on function public.registrar_abono_cobro(uuid, jsonb, text) to authenticated;

-- ---------- Comprobación (debe dar: 2 · 1 · false · false) ----------
select
  (select count(*) from pg_trigger where tgname in ('anticipos_cobro_trg', 'pedido_abonos_cobro_trg')) as triggers,
  (select count(*) from pg_proc where proname = 'registrar_abono_cobro' and pronamespace = 'public'::regnamespace) as firmas_abono,
  has_function_privilege('anon', 'public.registrar_abono_cobro(uuid,jsonb,text)', 'EXECUTE') as anon_abono,
  has_function_privilege('authenticated', 'public.cobro_revisar_liquidado(uuid,uuid)', 'EXECUTE') as auth_revisar;
