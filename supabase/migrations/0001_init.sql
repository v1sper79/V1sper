-- ============================================================
-- Trend IQ P0 数据库结构
-- 在 Supabase SQL Editor 里整段执行一次即可
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- 用户档案 ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nick text,
  plan text not null default 'free',
  watchlist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- 模拟账户 ----------
create table if not exists public.paper_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  equity numeric(18,4) not null default 1000,
  used_margin numeric(18,4) not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------- 模拟订单 ----------
create table if not exists public.paper_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sym text not null,
  dir text not null check (dir in ('long','short')),
  lev numeric(8,2) not null,
  margin numeric(18,4) not null,
  entry numeric(20,8) not null,
  sl numeric(20,8) not null,
  tp numeric(20,8) not null,
  liq numeric(20,8) not null,
  status text not null default 'open' check (status in ('open','closed')),
  pnl numeric(18,4),
  close_reason text,
  close_price numeric(20,8),
  imported boolean not null default false,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists idx_orders_user_status on public.paper_orders(user_id, status);

-- ---------- 信号 ----------
create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sym text not null,
  strat text not null,
  dir text not null,
  entry numeric(20,8),
  stop numeric(20,8),
  tp1 numeric(20,8),
  state text not null default 'armed',
  ttl_bars int not null default 12,
  created_at timestamptz not null default now()
);

-- ---------- 审计 ----------
create table if not exists public.audit_logs (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  action text not null,
  payload jsonb,
  ts timestamptz not null default now()
);
create index if not exists idx_audit_user on public.audit_logs(user_id, ts desc);

-- ---------- 权益 / 支付 / 激活码（P2 用，先建表） ----------
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free',
  expires_at timestamptz,
  source text
);

create table if not exists public.activations (
  code text primary key,
  plan text not null default 'pro',
  days int not null default 30,
  used_by uuid references auth.users(id),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  txid text not null,
  amount_usdt numeric(18,4),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text,
  created_at timestamptz not null default now(),
  unique (txid)
);

create table if not exists public.backtest_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  params jsonb,
  rows jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 注册时自动建档案与账户
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nick)
  values (new.id, coalesce(new.raw_user_meta_data->>'nick', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.paper_accounts (user_id, equity, used_margin)
  values (new.id, 1000, 0)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- RLS：每张表只允许读自己的行；写操作只走 RPC / service_role
-- ============================================================
alter table public.profiles       enable row level security;
alter table public.paper_accounts enable row level security;
alter table public.paper_orders   enable row level security;
alter table public.signals        enable row level security;
alter table public.audit_logs     enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.payments       enable row level security;
alter table public.backtest_runs  enable row level security;

drop policy if exists p_profiles_self on public.profiles;
create policy p_profiles_self on public.profiles for select using (id = auth.uid());
drop policy if exists p_acct_self on public.paper_accounts;
create policy p_acct_self on public.paper_accounts for select using (user_id = auth.uid());
drop policy if exists p_orders_self on public.paper_orders;
create policy p_orders_self on public.paper_orders for select using (user_id = auth.uid());
drop policy if exists p_sig_self on public.signals;
create policy p_sig_self on public.signals for select using (user_id = auth.uid());
drop policy if exists p_audit_self on public.audit_logs;
create policy p_audit_self on public.audit_logs for select using (user_id = auth.uid());
drop policy if exists p_sub_self on public.subscriptions;
create policy p_sub_self on public.subscriptions for select using (user_id = auth.uid());
drop policy if exists p_pay_self on public.payments;
create policy p_pay_self on public.payments for select using (user_id = auth.uid());
drop policy if exists p_bt_self on public.backtest_runs;
create policy p_bt_self on public.backtest_runs for select using (user_id = auth.uid());

-- 导入接口需要的两条写策略（只允许写入「已平仓 + imported」的历史行，绕不过开仓 RPC）
drop policy if exists p_orders_import on public.paper_orders;
create policy p_orders_import on public.paper_orders for insert
  with check (user_id = auth.uid() and imported = true and status = 'closed');

drop policy if exists p_profiles_upd on public.profiles;
create policy p_profiles_upd on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists p_audit_ins on public.audit_logs;
create policy p_audit_ins on public.audit_logs for insert
  with check (user_id = auth.uid());

-- 显式授权，不依赖项目级「自动授予新表 API 访问」开关
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.paper_accounts, public.paper_orders,
  public.signals, public.audit_logs, public.subscriptions, public.payments,
  public.backtest_runs to authenticated;
grant insert, update on public.profiles to authenticated;
grant insert on public.paper_orders to authenticated;
grant insert on public.audit_logs to authenticated;

select pg_notify('pgrst', 'reload schema');

-- activations 不给任何用户读权限（只有 service_role 能碰）

-- ============================================================
-- RPC：开仓（锁行 + 校验 + 原子写入）
-- ============================================================
create or replace function public.paper_open(
  p_sym text, p_dir text, p_lev numeric, p_margin numeric,
  p_entry numeric, p_sl numeric, p_tp numeric, p_mmr numeric
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_eq numeric; v_used numeric; v_liq numeric; v_notional numeric; v_cost numeric; v_risk numeric;
  v_id uuid;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NO_AUTH'); end if;

  select equity, used_margin into v_eq, v_used
    from public.paper_accounts where user_id = v_uid for update;
  if v_eq is null then return jsonb_build_object('ok', false, 'code', 'NO_ACCOUNT'); end if;

  if v_eq <= 0 then return jsonb_build_object('ok', false, 'code', 'EQUITY_NEG'); end if;
  if v_used + p_margin > v_eq * 0.9 then
    return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT', 'equity', v_eq, 'used', v_used);
  end if;
  if p_lev < 1 or p_lev > 50 then return jsonb_build_object('ok', false, 'code', 'BAD_LEV'); end if;

  v_notional := p_margin * p_lev;
  v_liq := case when p_dir = 'long'
    then p_entry * (1 - 1.0 / p_lev + p_mmr)
    else p_entry * (1 + 1.0 / p_lev - p_mmr) end;

  -- 止损必须落在强平线之内
  if p_dir = 'long' and not (p_sl < p_entry and p_sl > v_liq)
    then return jsonb_build_object('ok', false, 'code', 'BAD_SL', 'liq', v_liq); end if;
  if p_dir = 'short' and not (p_sl > p_entry and p_sl < v_liq)
    then return jsonb_build_object('ok', false, 'code', 'BAD_SL', 'liq', v_liq); end if;

  v_risk := abs(p_entry - p_sl) / p_entry * v_notional;
  if v_risk > v_eq * 0.02 then
    return jsonb_build_object('ok', false, 'code', 'RISK_TOO_BIG', 'risk', v_risk);
  end if;

  insert into public.paper_orders (user_id, sym, dir, lev, margin, entry, sl, tp, liq)
  values (v_uid, p_sym, p_dir, p_lev, p_margin, p_entry, p_sl, p_tp, v_liq)
  returning id into v_id;

  update public.paper_accounts
    set used_margin = used_margin + p_margin, updated_at = now()
    where user_id = v_uid;

  insert into public.audit_logs (user_id, action, payload)
  values (v_uid, 'paper_open', jsonb_build_object('order', v_id, 'sym', p_sym, 'dir', p_dir,
    'lev', p_lev, 'margin', p_margin, 'entry', p_entry, 'sl', p_sl, 'liq', v_liq));

  return jsonb_build_object('ok', true, 'id', v_id, 'liq', v_liq, 'risk', v_risk);
end $$;

-- ============================================================
-- RPC：按价格结算（止盈 / 止损 / 强平）
-- ============================================================
create or replace function public.paper_settle(p_sym text, p_mark numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  o record; v_exit numeric; v_reason text; v_pnl numeric; v_cost numeric;
  v_closed jsonb := '[]'::jsonb;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NO_AUTH'); end if;

  for o in select * from public.paper_orders
           where user_id = v_uid and status = 'open' and sym = p_sym
           for update
  loop
    v_exit := null; v_reason := null;
    if o.dir = 'long' then
      if p_mark <= o.liq then v_exit := o.liq; v_reason := 'liquidation';
      elsif p_mark <= o.sl then v_exit := o.sl; v_reason := 'stop';
      elsif p_mark >= o.tp then v_exit := o.tp; v_reason := 'take';
      end if;
    else
      if p_mark >= o.liq then v_exit := o.liq; v_reason := 'liquidation';
      elsif p_mark >= o.sl then v_exit := o.sl; v_reason := 'stop';
      elsif p_mark <= o.tp then v_exit := o.tp; v_reason := 'take';
      end if;
    end if;

    if v_exit is null then continue; end if;

    if v_reason = 'liquidation' then
      v_pnl := -o.margin;                     -- 爆仓：该笔保证金全损
    else
      v_cost := (o.margin * o.lev) * (0.0005 * 2 + 0.0002 * 2);
      v_pnl := (v_exit - o.entry) / o.entry * (o.margin * o.lev)
               * (case when o.dir = 'long' then 1 else -1 end) - v_cost;
    end if;

    update public.paper_orders
      set status = 'closed', pnl = v_pnl, close_reason = v_reason,
          close_price = v_exit, closed_at = now()
      where id = o.id;

    update public.paper_accounts
      set equity = equity + v_pnl,
          used_margin = greatest(0, used_margin - o.margin),
          updated_at = now()
      where user_id = v_uid;

    v_closed := v_closed || jsonb_build_object('id', o.id, 'reason', v_reason,
      'exit', v_exit, 'pnl', v_pnl);
  end loop;

  if jsonb_array_length(v_closed) > 0 then
    insert into public.audit_logs (user_id, action, payload)
    values (v_uid, 'paper_settle', jsonb_build_object('sym', p_sym, 'mark', p_mark, 'closed', v_closed));
  end if;

  return jsonb_build_object('ok', true, 'closed', v_closed);
end $$;

-- ============================================================
-- RPC：手动平仓
-- ============================================================
create or replace function public.paper_close(p_id uuid, p_price numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); o record; v_pnl numeric; v_cost numeric;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NO_AUTH'); end if;
  select * into o from public.paper_orders
    where id = p_id and user_id = v_uid and status = 'open' for update;
  if o.id is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;

  v_cost := (o.margin * o.lev) * (0.0005 * 2 + 0.0002 * 2);
  v_pnl := (p_price - o.entry) / o.entry * (o.margin * o.lev)
           * (case when o.dir = 'long' then 1 else -1 end) - v_cost;

  update public.paper_orders set status='closed', pnl=v_pnl, close_reason='manual',
    close_price=p_price, closed_at=now() where id=o.id;
  update public.paper_accounts set equity = equity + v_pnl,
    used_margin = greatest(0, used_margin - o.margin), updated_at=now() where user_id=v_uid;
  insert into public.audit_logs (user_id, action, payload)
    values (v_uid, 'paper_close', jsonb_build_object('id', p_id, 'price', p_price, 'pnl', v_pnl));
  return jsonb_build_object('ok', true, 'pnl', v_pnl);
end $$;

grant execute on function public.paper_open(text,text,numeric,numeric,numeric,numeric,numeric,numeric) to authenticated;
grant execute on function public.paper_settle(text,numeric) to authenticated;
grant execute on function public.paper_close(uuid,numeric) to authenticated;
