-- Optional server intake only. Review grants and the proxy contract in
-- docs/REVIEW_INTAKE.md before applying to a server with migration 005.
begin;

create table if not exists public.review_intake_counts (
  period bigint not null,
  token text not null check (token ~ '^[0-9a-f]{64}$'),
  used smallint not null check (used between 1 and 5),
  primary key (period, token)
);

alter table public.review_intake_counts enable row level security;
revoke all on public.review_intake_counts from public, anon, authenticated;
grant select, insert, update, delete on public.review_intake_counts to service_role;
-- The optional endpoint replaces direct anonymous writes. Never grant public reads.
revoke insert on public.review_suggestions from public, anon, authenticated;
grant insert on public.review_suggestions to service_role;

create or replace function public.submit_review_suggestion(
  p_period bigint, p_token text, p_type text, p_kindergarten text, p_url text,
  p_title text, p_source text, p_review text, p_reason text, p_email text
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  n integer;
begin
  if p_period is distinct from floor(extract(epoch from statement_timestamp()) / 3600)::bigint then
    raise exception 'Expired rate window';
  end if;

  delete from public.review_intake_counts where period < p_period;
  insert into public.review_intake_counts as c (period, token, used)
    values (p_period, p_token, 1)
    on conflict (period, token) do update set used = c.used + 1 where c.used < 5
    returning used into n;
  if n is null then return -1; end if;
  insert into public.review_suggestions (
    type, kindergarten_id, url, title, source, review_id, reason, submitter_email
  ) values (
    p_type, p_kindergarten, p_url, p_title, p_source, p_review, p_reason, p_email
  );
  return 5 - n;
end;
$$;

revoke all on function public.submit_review_suggestion(bigint,text,text,text,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.submit_review_suggestion(bigint,text,text,text,text,text,text,text,text,text)
  to service_role;

commit;
