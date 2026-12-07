-- Phase 7 final review fixes.
--  1. mod_unflag: lifts a flag and nothing else. A trusted account is never demoted (trust is
--     sticky), and no moderator event is added for it (that would reset the report window).
--  2. Defence in depth: no direct writes to device_attestations or activities from client roles.
--     RLS already refuses them; every writer is a security definer function or the service role.

create function public.mod_unflag(p_username text, p_note text default null)
returns public.trust_level
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_level public.trust_level;
begin
  select id, trust_level into v_id, v_level from public.profiles
  where username operator(extensions.=) p_username::extensions.citext
  for no key update;
  if v_id is null then
    raise exception 'profile_not_found';
  end if;
  if v_level <> 'flagged' then
    raise exception 'not_flagged';
  end if;
  perform public._set_trust(v_id, 'new', 'moderator', nullif(btrim(p_note), ''));
  select trust_level into v_level from public.profiles where id = v_id;
  return v_level;
end;
$$;

revoke all on function public.mod_unflag(text, text) from public, anon, authenticated;
grant execute on function public.mod_unflag(text, text) to service_role;

revoke insert, update, delete on public.device_attestations from anon, authenticated;
revoke insert, update, delete on public.activities from anon, authenticated;
