-- ---------------------------------------------------------------------------
-- Rabiti v4 — link page extras (optional, additive)
--
-- Adds two things the new link page uses:
--   1. rabiti_leads: e-mail subscribers and contact-form messages from the
--      public page. Visitors can only insert through rabiti_lead(); owners can
--      read and delete their own rows.
--   2. rabiti_link_stats(): per-link clicks, daily views/clicks and referrers.
--
-- Run once, after schema.sql, v2.sql and v3-receipts.sql. It does not change
-- any existing function or table, so the store keeps working without it.
-- ---------------------------------------------------------------------------
begin;

create table if not exists public.rabiti_leads (
  id uuid primary key default gen_random_uuid(),
  store_slug text not null references public.rabiti_stores(slug) on update cascade on delete cascade,
  kind text not null check (kind in ('subscribe','contact')),
  block_id text not null default '',
  name text not null default '',
  email text not null,
  phone text not null default '',
  message text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists rabiti_leads_store_created on public.rabiti_leads(store_slug, created_at desc);
create index if not exists rabiti_leads_store_email on public.rabiti_leads(store_slug, lower(email));

alter table public.rabiti_leads enable row level security;
revoke all on public.rabiti_leads from public, anon, authenticated;
grant select, delete on public.rabiti_leads to authenticated;

drop policy if exists rabiti_leads_owner_read on public.rabiti_leads;
create policy rabiti_leads_owner_read on public.rabiti_leads
  for select to authenticated
  using (exists (select 1 from public.rabiti_stores s where s.slug = store_slug and s.owner_id = auth.uid()));

drop policy if exists rabiti_leads_owner_delete on public.rabiti_leads;
create policy rabiti_leads_owner_delete on public.rabiti_leads
  for delete to authenticated
  using (exists (select 1 from public.rabiti_stores s where s.slug = store_slug and s.owner_id = auth.uid()));

-- Public insert path with validation and light rate limits.
create or replace function rabiti_private.rabiti_lead(
  p_slug text, p_kind text, p_block text, p_name text, p_email text, p_phone text, p_message text
) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  v_email text := lower(btrim(coalesce(p_email,'')));
begin
  if coalesce(p_kind,'') not in ('subscribe','contact') then raise exception 'INVALID_LEAD'; end if;
  if not exists (select 1 from public.rabiti_pages where slug = p_slug) then raise exception 'STORE_NOT_PUBLISHED'; end if;
  if length(v_email) > 160 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    raise exception 'INVALID_EMAIL';
  end if;
  if p_kind = 'contact' and btrim(coalesce(p_message,'')) = '' then raise exception 'INVALID_LEAD'; end if;
  if (select count(*) from public.rabiti_leads
      where store_slug = p_slug and lower(email) = v_email and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'TOO_MANY_LEADS';
  end if;
  if (select count(*) from public.rabiti_leads
      where store_slug = p_slug and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'TOO_MANY_LEADS';
  end if;
  -- A repeated subscription is accepted silently and not stored twice.
  if p_kind = 'subscribe' and exists (
    select 1 from public.rabiti_leads where store_slug = p_slug and kind = 'subscribe' and lower(email) = v_email
  ) then
    return true;
  end if;
  insert into public.rabiti_leads(store_slug, kind, block_id, name, email, phone, message)
  values (
    p_slug, p_kind, left(coalesce(p_block,''), 40), left(btrim(coalesce(p_name,'')), 80), v_email,
    left(btrim(coalesce(p_phone,'')), 30), left(btrim(coalesce(p_message,'')), 1500)
  );
  return true;
end $$;

-- Owner-only statistics for the link page. Clicks are stored by rabiti_track()
-- as type 'link_click' with the block id in product_id.
create or replace function rabiti_private.rabiti_link_stats(p_days integer default 30)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_slug text;
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_from timestamptz;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select s.slug into v_slug from public.rabiti_stores s where s.owner_id = auth.uid();
  if not found then raise exception 'STORE_REQUIRED'; end if;
  v_from := date_trunc('day', now()) - make_interval(days => v_days - 1);

  return jsonb_build_object(
    'days', v_days,
    'views', (select count(*) from public.rabiti_events
      where store_slug = v_slug and type = 'page_view' and created_at >= v_from),
    'visitors', (select count(distinct visitor) from public.rabiti_events
      where store_slug = v_slug and type = 'page_view' and visitor <> '' and created_at >= v_from),
    'clicks', (select count(*) from public.rabiti_events
      where store_slug = v_slug and type = 'link_click' and created_at >= v_from),
    'shares', (select count(*) from public.rabiti_events
      where store_slug = v_slug and type = 'share' and created_at >= v_from),
    'links', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'clicks', t.clicks, 'visitors', t.visitors) order by t.clicks desc), '[]'::jsonb)
      from (
        select e.product_id as id, count(*) as clicks, count(distinct nullif(e.visitor, '')) as visitors
        from public.rabiti_events e
        where e.store_slug = v_slug and e.type = 'link_click' and e.created_at >= v_from
        group by e.product_id
        order by count(*) desc
        limit 200
      ) t
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d, 'YYYY-MM-DD'),
        'views', (select count(*) from public.rabiti_events e
          where e.store_slug = v_slug and e.type = 'page_view' and e.created_at >= d and e.created_at < d + interval '1 day'),
        'clicks', (select count(*) from public.rabiti_events e
          where e.store_slug = v_slug and e.type = 'link_click' and e.created_at >= d and e.created_at < d + interval '1 day')
      ) order by d), '[]'::jsonb)
      from generate_series(v_from, date_trunc('day', now()), interval '1 day') d
    ),
    'referrers', (
      select coalesce(jsonb_agg(jsonb_build_object('host', r.host, 'views', r.n) order by r.n desc), '[]'::jsonb)
      from (
        select coalesce(substring(e.referrer from '^[A-Za-z]+://([^/:?#]+)'), '') as host, count(*) as n
        from public.rabiti_events e
        where e.store_slug = v_slug and e.type = 'page_view' and e.created_at >= v_from
        group by 1
        order by 2 desc
        limit 12
      ) r
    )
  );
end $$;

create or replace function public.rabiti_lead(
  p_slug text, p_kind text, p_block text, p_name text, p_email text, p_phone text, p_message text
) returns boolean language sql security invoker set search_path='' as $$
  select rabiti_private.rabiti_lead(p_slug, p_kind, p_block, p_name, p_email, p_phone, p_message)
$$;
create or replace function public.rabiti_link_stats(p_days integer default 30)
returns jsonb language sql security invoker set search_path='' as $$
  select rabiti_private.rabiti_link_stats(p_days)
$$;

revoke all on function
  rabiti_private.rabiti_lead(text,text,text,text,text,text,text),
  rabiti_private.rabiti_link_stats(integer),
  public.rabiti_lead(text,text,text,text,text,text,text),
  public.rabiti_link_stats(integer)
from public, anon, authenticated;

grant execute on function
  rabiti_private.rabiti_lead(text,text,text,text,text,text,text),
  public.rabiti_lead(text,text,text,text,text,text,text)
to anon, authenticated;

grant execute on function
  rabiti_private.rabiti_link_stats(integer),
  public.rabiti_link_stats(integer)
to authenticated;

commit;
