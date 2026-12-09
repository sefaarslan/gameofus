-- =============================================================================
-- Ödüllü reklam sunucu doğrulaması (AdMob SSV).
--
--  * ad_reward_verifications: Google'ın imzalı geri çağrısı (GET /api/ads/ssv) doğrulanınca yazılır. `transaction_id` tekil;
--    `ref_id` = mobilin gönderdiği `custom_data` (= coins/earn'deki refId).
--  * consume_ad_reward(): `AD_SSV_ENFORCE=true` iken coins/earn bunu çağırır. Kullanıcının bu refId için doğrulanmış kaydını kilitler,
--    coin'i apply_coins ile verir ve kaydı tüketilmiş işaretler (ATOMİK). Kayıt yoksa AD_NOT_VERIFIED. Tekrar çağrı coin vermez.
--  * RLS açık ve hiç policy yok: yalnızca service role.
-- =============================================================================
begin;

create table if not exists public.ad_reward_verifications (
  transaction_id text primary key,
  user_id        uuid not null references public.users (id) on delete cascade,
  ref_id         text not null,
  ad_unit        text not null,
  ad_network     text,
  reward_amount  int,
  verified_at    timestamptz not null default now(),
  consumed_at    timestamptz
);
create index if not exists idx_ad_reward_verifications_user_ref on public.ad_reward_verifications (user_id, ref_id);

alter table public.ad_reward_verifications enable row level security;
revoke all on public.ad_reward_verifications from anon, authenticated;

create or replace function public.consume_ad_reward(p_user uuid, p_ref text, p_amount int)
returns table (balance int, applied boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx       text;
  v_consumed timestamptz;
  v_balance  int;
  v_applied  boolean;
begin
  select v.transaction_id, v.consumed_at into v_tx, v_consumed
    from public.ad_reward_verifications v
   where v.user_id = p_user and v.ref_id = p_ref
   order by v.consumed_at nulls first
   limit 1
   for update;
  if not found then
    raise exception 'AD_NOT_VERIFIED';
  end if;

  -- Tüketilmiş kayıt için apply_coins aynı ref'le idempotenttir (coin vermez, applied = false)
  select a.balance, a.applied into v_balance, v_applied from public.apply_coins(p_user, p_amount, 'ad_reward', p_ref) a;
  if v_consumed is null then
    update public.ad_reward_verifications set consumed_at = now() where transaction_id = v_tx;
  end if;
  return query select v_balance, v_applied;
end;
$$;

revoke all on function public.consume_ad_reward(uuid, text, int) from public, anon, authenticated;
grant execute on function public.consume_ad_reward(uuid, text, int) to service_role;

commit;
