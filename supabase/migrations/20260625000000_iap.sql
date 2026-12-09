-- =============================================================================
-- Uygulama içi satın alma (mobil, RevenueCat): POST /api/iap/verify ve GET /api/users/purchases.
--
--  * purchases: ürün kimliği, verilen coin/tier, sandbox ve geri yükleme bilgisi eklenir; yeni ürün türleri 'tier' ve 'coins'.
--  * iap_apply(): doğrulanmış bir mağaza işlemini ATOMİK ve İDEMPOTENT uygular (yalnızca service role):
--      - İşlem kimliği (provider_transaction_id) ilk kez geliyorsa: kayıt eklenir; tier ürününde tier yükseltilir (yalnızca yükselir)
--        ve hediye coin hesap başına bir kez verilir (ref 'tier_gift'); coin paketinde coin eklenir (ref 'iap:<işlem>').
--      - Aynı kullanıcı aynı işlemi tekrar gönderirse (yeniden deneme / geri yükleme): coin eklenmez, tier yine en az ürünün tier'ı yapılır.
--      - İşlem SİLİNMİŞ bir hesaba aitse (user_id boş): tier ürünü yeni hesaba bağlanır ve tier geri yüklenir; coin verilmez.
--      - İşlem başka (yaşayan) bir hesaba aitse: PURCHASE_USER_MISMATCH.
--  * Tier sırası: free < lite < premium. Bu fonksiyon tier'ı asla düşürmez.
-- =============================================================================
begin;

alter table public.purchases drop constraint if exists purchases_product_type_check;
alter table public.purchases add constraint purchases_product_type_check
  check (product_type in ('premium_package', 'room_credit_pack', 'tier', 'coins'));

alter table public.purchases add column if not exists product_id    text;
alter table public.purchases add column if not exists coins_granted int  not null default 0;
alter table public.purchases add column if not exists tier_granted  text;
alter table public.purchases add column if not exists sandbox       boolean not null default false;
alter table public.purchases add column if not exists restored_at   timestamptz;

create index if not exists idx_purchases_user on public.purchases (user_id, created_at desc);

create or replace function public.iap_apply(
  p_user     uuid,
  p_product  text,
  p_kind     text,     -- 'tier' | 'coins'
  p_tier     text,     -- tier ürününde ulaşılan tier; coin paketinde null
  p_coins    int,      -- tier ürününde hediye coin, coin paketinde paket miktarı
  p_provider text,     -- 'app_store' | 'play_store'
  p_tx       text,     -- mağaza işlem kimliği
  p_sandbox  boolean
) returns table (balance int, tier text, applied boolean, restored boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier     text;
  v_balance  int;
  v_owner    uuid;
  v_found    boolean := false;
  v_granted  int := 0;
  v_applied  boolean;
  v_rank     constant text[] := array['free', 'lite', 'premium'];
begin
  if p_kind not in ('tier', 'coins') then raise exception 'INVALID_KIND'; end if;
  if p_kind = 'tier' and (p_tier is null or array_position(v_rank, p_tier) is null) then raise exception 'INVALID_TIER'; end if;
  if p_coins < 0 then raise exception 'INVALID_COINS'; end if;

  -- Kullanıcı satırı kilitlenir: aynı kullanıcının eşzamanlı satın almaları sıraya girer
  select u.tier into v_tier from public.users u where u.id = p_user for update;
  if not found then raise exception 'USER_NOT_FOUND'; end if;

  -- Aynı işlem daha önce işlendi mi? (unique: provider_transaction_id)
  select p.user_id, true into v_owner, v_found from public.purchases p where p.provider_transaction_id = p_tx for update;

  if v_found then
    if v_owner is not null and v_owner <> p_user then
      raise exception 'PURCHASE_USER_MISMATCH';
    end if;
    -- Geri yükleme / yeniden deneme: coin eklenmez; tier ürünü tier'ı geri yükler (yalnızca yükselir)
    if p_kind = 'tier' and array_position(v_rank, p_tier) > array_position(v_rank, v_tier) then
      update public.users set tier = p_tier where id = p_user;
      v_tier := p_tier;
    end if;
    if v_owner is null then
      if p_kind = 'tier' then
        update public.purchases set user_id = p_user, restored_at = now() where provider_transaction_id = p_tx;
      end if;
    end if;
    select u.room_credits into v_balance from public.users u where u.id = p_user;
    return query select v_balance, v_tier, false, (v_owner is null and p_kind = 'tier');
    return;
  end if;

  -- İlk kez: önce kayıt (eşzamanlı ikinci istek unique ihlaline düşer), sonra tier ve coin
  insert into public.purchases (user_id, product_type, provider, provider_transaction_id, product_id, status, tier_granted, sandbox)
  values (p_user, p_kind, p_provider, p_tx, p_product, 'completed', case when p_kind = 'tier' then p_tier end, p_sandbox);

  if p_kind = 'tier' then
    if array_position(v_rank, p_tier) > array_position(v_rank, v_tier) then
      update public.users set tier = p_tier where id = p_user;
      v_tier := p_tier;
    end if;
    if p_coins > 0 then
      -- Hediye coin hesap başına BİR kez
      select a.applied into v_applied from public.apply_coins(p_user, p_coins, 'purchase', 'tier_gift') a;
      if v_applied then v_granted := p_coins; end if;
    end if;
  else
    select a.applied into v_applied from public.apply_coins(p_user, p_coins, 'purchase', 'iap:' || p_tx) a;
    if v_applied then v_granted := p_coins; end if;
  end if;

  update public.purchases set coins_granted = v_granted where provider_transaction_id = p_tx;
  select u.room_credits into v_balance from public.users u where u.id = p_user;
  return query select v_balance, v_tier, true, false;
end;
$$;

revoke all on function public.iap_apply(uuid, text, text, text, int, text, text, boolean) from public, anon, authenticated;
grant execute on function public.iap_apply(uuid, text, text, text, int, text, text, boolean) to service_role;

commit;
