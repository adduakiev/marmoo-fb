begin;
create schema if not exists marmoo_bi;
revoke all on schema marmoo_bi from public;
set local search_path=pg_catalog,marmoo_bi;

-- Dedicated to the Marmoo Olimpiiska source. No public API schema or browser credentials.
create table if not exists marmoo_bi.snapshots (
 from_day date not null,
 to_day date not null,
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 payload jsonb not null,
 daily jsonb generated always as (payload#>'{cache,daily}') stored,
 first_seen timestamptz not null default transaction_timestamp(),
 captured_at timestamptz not null default transaction_timestamp(),
 primary key (from_day,to_day,sha256),
 check (from_day >= date '2026-06-18' and to_day between from_day and from_day+27),
 check (payload ?& array['sales','expenses','purchases','ingredients','visits','pnl','cache']),
 check (coalesce(jsonb_array_length(payload#>'{cache,daily}'),0) = to_day-from_day+1)
);
revoke all on marmoo_bi.snapshots from public;
alter table marmoo_bi.snapshots enable row level security;
-- The scheduler connects as the private schema owner. No policies granted to API roles.
create index if not exists snapshots_latest on marmoo_bi.snapshots(from_day,to_day desc,captured_at desc);
create or replace view marmoo_bi.current_blocks as
 select distinct on (from_day) from_day,to_day,captured_at,sha256,payload,daily
 from marmoo_bi.snapshots
 order by from_day,to_day desc,captured_at desc,sha256;
create or replace view marmoo_bi.daily_cache as
 select (x->>'day')::date as day,
  (x->>'sales')::numeric as sales,(x->>'cost')::numeric as cost,
  (x->>'discount')::numeric as discount,(x->>'profit')::numeric as gross_profit,
  (x->>'orders')::integer as orders,(x->>'guests')::integer as hall_guests,
  (x->>'guestOrders')::integer as hall_recorded_orders,
  (x->>'cogs')::numeric as ledger_cogs,(x->>'expenses')::numeric as expenses,
  (x->>'invoices')::numeric as purchases,(x->>'componentGap')::numeric as component_gap,
  (x->>'review')::boolean as review,x->'channels' as channels,b.captured_at
 from marmoo_bi.current_blocks b cross join lateral jsonb_array_elements(b.daily) as v(x);
create or replace view marmoo_bi.catalog as
 select distinct x->>'code' as code,x->>'dish' as raw_name,x->>'category' as category,
   x->>'unit' as unit,x->>'name' as canonical_name,x->>'tag' as marker,x->>'family' as family_key
 from marmoo_bi.current_blocks b cross join lateral jsonb_array_elements(b.payload#>'{cache,products}') as v(x);
create or replace view marmoo_bi.price_history as
 with products as materialized (
  select b.from_day,ord-1 as sku,p
  from marmoo_bi.current_blocks b
  cross join lateral jsonb_array_elements(b.payload#>'{cache,products}') with ordinality as u(p,ord)
 )
 select (x->>'day')::date as day,x->>'channel' as channel,
   p->>'code' as code,p->>'dish' as raw_name,p->>'unit' as unit,p->>'family' as family_key,
   qty,(x->>'gross')::numeric/nullif(qty,0) as mean_list_price,
   (x->>'net')::numeric/nullif(qty,0) as mean_paid_price,
   (x->>'cost')::numeric/nullif(qty,0) as mean_cost
 from marmoo_bi.current_blocks b
 cross join lateral jsonb_array_elements(b.payload#>'{cache,prices}') as v(x)
 cross join lateral (select (x->>'qty')::numeric as qty) z
 join products u on b.from_day=u.from_day and (x->>'sku')::integer=u.sku;
create or replace view marmoo_bi.recipe_history as
 with observed as (
 select (x->>'day')::date as day,x->>'code' as code,x->>'unit' as unit,x->'components' as components
 from marmoo_bi.current_blocks b cross join lateral jsonb_array_elements(b.payload#>'{cache,recipes}') as v(x)
 )
 select *,components is distinct from lag(components) over (partition by code,unit order by day) as first_or_changed
 from observed;
revoke all on all tables in schema marmoo_bi from public;
commit;
