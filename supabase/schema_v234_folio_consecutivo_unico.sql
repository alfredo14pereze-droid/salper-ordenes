-- =====================================================================
-- SALPER · V234 — Un solo consecutivo de folio para todos los tipos de orden
--
-- Antes cada tipo llevaba su propia numeración (SUB-066, ESC-089, IND-067),
-- así que el mismo número existía varias veces y al buscarlo en Microsip
-- salían varias órdenes. Ahora todas toman el número de orders_folio_seq:
-- ESC-090, IND-091, SUB-092… El prefijo del tipo se conserva.
--
-- · Las órdenes que ya existen NO cambian de folio.
-- · Arranca después del número más alto usado por cualquier tipo, para que
--   ningún folio nuevo repita el número de uno anterior.
-- · Un tipo nuevo entra solo al mismo consecutivo.
-- · No toca pedidos (PED-), pendientes (P-), traspasos (T-) ni compras.
--
-- Las secuencias viejas folio_seq_<tipo> se quedan sin uso (create_order_type
-- las sigue creando; no afectan). Para revertir: volver a correr la función
-- assign_order_folio de schema_v5_folios.sql, con cada folio_seq_<tipo>
-- adelantada al número más alto de su prefijo.
-- =====================================================================
begin;

-- Que no se cree una orden con la numeración vieja mientras se calcula el inicio.
lock table public.orders in share row exclusive mode;

create sequence if not exists public.orders_folio_seq;
revoke all on sequence public.orders_folio_seq from anon, public, authenticated;

-- greatest(...) con el valor actual: volver a correr este archivo no regresa el consecutivo.
select setval(
  'public.orders_folio_seq',
  greatest(
    (select coalesce(max(substring(order_number from '(\d+)$')::bigint), 0) from public.orders),
    (select coalesce(max(last_value), 0) from pg_sequences
      where schemaname = 'public'
        and (sequencename = 'orders_folio_seq'
             or sequencename in (select 'folio_seq_' || key from public.order_types))),
    1
  ),
  true
);

create or replace function public.assign_order_folio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_texto text;
begin
  select folio_prefix into v_prefix from public.order_types where key = NEW.order_type_key;
  if v_prefix is null then
    raise exception 'El tipo de orden "%" no tiene un prefijo de folio configurado.', NEW.order_type_key;
  end if;

  v_texto := nextval('public.orders_folio_seq')::text;
  -- greatest: lpad recorta si el texto es más largo que el ancho (1000 → 100).
  NEW.order_number := v_prefix || '-' || lpad(v_texto, greatest(3, length(v_texto)), '0');
  return NEW;
end;
$$;

commit;

-- Verificación (no gasta folios):
--   select last_value from public.orders_folio_seq;
