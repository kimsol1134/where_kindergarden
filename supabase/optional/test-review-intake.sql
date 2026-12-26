-- Run only on an empty, disposable test database with roles and review-intake.sql.
begin;
do $$
begin
  if has_table_privilege('anon','public.review_suggestions','INSERT')
    or has_table_privilege('authenticated','public.review_intake_counts','SELECT')
    or has_function_privilege('anon',
       'public.submit_review_suggestion(bigint,text,text,text,text,text,text,text,text,text)','EXECUTE')
    then raise exception 'Unexpected client grants'; end if;
end;
$$;
set local role service_role;
do $$
declare
  h bigint := floor(extract(epoch from statement_timestamp()) / 3600);
  n int;
begin
  insert into public.review_intake_counts values (h-1, repeat('c',64), 1);
  begin
    perform public.submit_review_suggestion(h, repeat('a',64), 'delete','test',
       null,null,null,null,null,null);
    raise exception 'Invalid proposal was inserted';
  exception when check_violation then null;
  end;
  for i in 1..6 loop
    select public.submit_review_suggestion(h, repeat('a',64), 'delete','test',
        null,null,null,'rev-1','reason',null) into n;
    if n <> 5 - i then raise exception 'Unexpected remaining count'; end if;
  end loop;
  if public.submit_review_suggestion(h, repeat('b',64), 'add','test',
        'https://example.org','title','other',null,null,null) <> 4
    then raise exception 'Different token got throttled'; end if;
  if (select count(*) from public.review_intake_counts) <> 2
    then raise exception 'Unexpected token count'; end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.review_suggestions) <> 6
    or exists(select 1 from public.review_suggestions where submitter_ip is not null)
    then raise exception 'Unexpected proposals or raw addresses'; end if;
end;
$$;
rollback;
