-- Owner-only deployment test. No memberships are created.
begin;
do $$
begin
 if has_table_privilege('authenticated','marmoo_bi.snapshots','select')
 or has_table_privilege('authenticated','marmoo_bi.members','insert')
 or has_table_privilege('authenticated','marmoo_bi.daily_cache','select')
 or has_function_privilege('anon','public.marmoo_daily_report(date,date)','execute')
 or not has_function_privilege('authenticated','public.marmoo_daily_report(date,date)','execute') then
  raise exception 'MARMOO grants need review';
 end if;
end $$;
set local role authenticated;
do $$
begin
 begin
  perform public.marmoo_daily_report(current_date-1,current_date-1);
  raise exception 'MARMOO expected denial for missing membership';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;

