-- Optional Supabase module. Apply only to the chosen project after schema.sql.
begin;
set local search_path=pg_catalog;
create table if not exists marmoo_bi.members(
 user_id uuid primary key references auth.users(id) on delete cascade,
 access_role text not null check(access_role in ('management','chef','marketing','venue')),
 enabled boolean not null default true
);
alter table marmoo_bi.members enable row level security;
revoke all on all tables in schema marmoo_bi from public,anon,authenticated;
revoke all on schema marmoo_bi from public,anon,authenticated;
grant usage on schema marmoo_bi to authenticated;

-- Only the owner reads raw snapshots. Membership is checked again at each call.
create or replace function marmoo_bi.read_report(first_day date,last_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 role_name text;
 result jsonb;
begin
 select access_role into role_name from marmoo_bi.members where user_id=auth.uid() and enabled;
 if role_name is null then raise insufficient_privilege using message='MARMOO access required'; end if;
 if first_day is null or last_day is null or last_day<first_day or last_day-first_day>92 then
  raise exception 'MARMOO invalid range';
 end if;
 -- Each JSON object is an explicit allow-list. No raw order or staff identifiers.
 select coalesce(jsonb_agg(
 case role_name
  when 'management' then to_jsonb(d)
  when 'chef' then jsonb_build_object('day',d.day,'orders',d.orders,'cost',d.cost,'purchases',d.purchases,'component_gap',d.component_gap,'review',d.review)
  when 'marketing' then jsonb_build_object('day',d.day,'sales',d.sales,'discount',d.discount,'orders',d.orders,'guests',d.hall_guests,'channels',
   (select jsonb_object_agg(key,jsonb_build_object('sales',value->'sales','orders',value->'orders')) from jsonb_each(d.channels)))
  when 'venue' then jsonb_build_object('day',d.day,'orders',d.orders,'hall_guests',d.hall_guests,'sales',d.sales,'review',d.review)
 end order by d.day),'[]'::jsonb)
 into result from marmoo_bi.daily_cache d where d.day between first_day and last_day;
 return jsonb_build_object('role',role_name,'days',result,'complete',jsonb_array_length(result)=last_day-first_day+1);
end;
$$;
revoke all on function marmoo_bi.read_report(date,date) from public,anon,authenticated;
grant execute on function marmoo_bi.read_report(date,date) to authenticated;
create or replace function public.marmoo_daily_report(first_day date,last_day date)
returns jsonb language sql stable security invoker set search_path = '' as $$
 select marmoo_bi.read_report(first_day,last_day)
$$;
revoke all on function public.marmoo_daily_report(date,date) from public,anon,authenticated;
grant execute on function public.marmoo_daily_report(date,date) to authenticated;
commit;

