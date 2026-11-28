-- =====================================================================
-- SALPER · V225 — Entrega con cobro (Fase 1: solo esquema)
--
-- Aditivo y compatible con la app actual:
--   * anticipos y pedido_abonos (ya existen) ganan `tipo` y `referencia`,
--     y aceptan más métodos de pago. Las filas viejas quedan como
--     tipo = 'anticipo' (orden) / 'abono' (pedido). 'tarjeta' sigue válido.
--   * Tabla nueva orden_entrega_cobro: cómo se cerró la venta al entregar
--     (liquidado / crédito / sin cobro). Va aparte de `orders` porque
--     `orders` la puede leer cualquier rol (y el invitado con liga); esta
--     solo la ven los roles de dinero (fin_puede_ver), igual que anticipos.
--   * No se migra ninguna orden: las ya entregadas no tienen fila aquí.
--   * No se crean funciones todavía (van en V226, Fase 2).
-- =====================================================================

-- ---------- 1. anticipos (pagos de una orden suelta) ----------
alter table public.anticipos
  add column if not exists tipo text not null default 'anticipo',
  add column if not exists referencia text;

alter table public.anticipos drop constraint if exists anticipos_tipo_check;
alter table public.anticipos add constraint anticipos_tipo_check
  check (tipo in ('anticipo', 'abono', 'liquidacion'));

alter table public.anticipos drop constraint if exists anticipos_metodo_pago_check;
alter table public.anticipos add constraint anticipos_metodo_pago_check
  check (metodo_pago in ('efectivo', 'transferencia', 'tarjeta', 'tarjeta_debito', 'tarjeta_credito',
                         'cheque', 'deposito', 'otro'));

-- ---------- 2. pedido_abonos (pagos de un pedido agrupado) ----------
alter table public.pedido_abonos
  add column if not exists tipo text not null default 'abono',
  add column if not exists referencia text;

alter table public.pedido_abonos drop constraint if exists pedido_abonos_tipo_check;
alter table public.pedido_abonos add constraint pedido_abonos_tipo_check
  check (tipo in ('anticipo', 'abono', 'liquidacion'));

alter table public.pedido_abonos drop constraint if exists pedido_abonos_metodo_pago_check;
alter table public.pedido_abonos add constraint pedido_abonos_metodo_pago_check
  check (metodo_pago in ('efectivo', 'transferencia', 'tarjeta', 'tarjeta_debito', 'tarjeta_credito',
                         'cheque', 'deposito', 'otro'));

-- ---------- 3. Cómo se entregó cada orden ----------
create table if not exists public.orden_entrega_cobro (
  order_id uuid primary key references public.orders(id) on delete cascade,
  condicion_entrega text not null check (condicion_entrega in ('liquidado', 'credito', 'sin_cobro')),
  credito_fecha_limite date,
  credito_nota text,
  -- Foto del momento de la entrega (las cuentas vivas se recalculan).
  total_al_entregar numeric(12,2),
  resto_al_entregar numeric(12,2),
  pedido_id uuid references public.pedidos(id),   -- si la orden estaba en un pedido al entregarla
  entregado_en timestamptz not null default now(),
  entregado_por uuid references auth.users(id),
  entregado_por_nombre text,
  liquidado_en timestamptz,                        -- cuándo un crédito llegó a $0
  actualizado_en timestamptz not null default now()
);

create index if not exists orden_entrega_cobro_credito_idx
  on public.orden_entrega_cobro (condicion_entrega) where condicion_entrega = 'credito';

alter table public.orden_entrega_cobro enable row level security;

drop policy if exists "Lectura de entrega y cobro" on public.orden_entrega_cobro;
create policy "Lectura de entrega y cobro" on public.orden_entrega_cobro
  for select to authenticated using (public.fin_puede_ver());

revoke all on public.orden_entrega_cobro from public, anon;
grant select on public.orden_entrega_cobro to authenticated;

-- ---------- Comprobación (debe dar: 2 · 2 · true · true · false · 0) ----------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'anticipos' and column_name in ('tipo', 'referencia')) as anticipos_cols,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'pedido_abonos' and column_name in ('tipo', 'referencia')) as abonos_cols,
  (select count(*) filter (where tipo = 'anticipo') = count(*) from public.anticipos) as anticipos_viejos_ok,
  (select relrowsecurity from pg_class where oid = 'public.orden_entrega_cobro'::regclass) as rls,
  has_table_privilege('anon', 'public.orden_entrega_cobro', 'SELECT') as anon_lee,
  (select count(*) from public.orden_entrega_cobro) as filas;
