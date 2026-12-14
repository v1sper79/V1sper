# Trend IQ · P0（Next.js + Supabase）

可真实上线的最小产品骨架：**服务端注册登录 + 行情代理 + 服务端记账模拟盘**。
P0 冻结 18 套策略，页面不展示未接入的信号，不伪造任何"能用"的按钮。

> 不构成投资建议。模拟盘按真实成本结构计费，但不等价于真实成交。

## 一、5 分钟本地跑起来

```bash
# 1. 装依赖
npm install

# 2. 配环境变量（复制模板后填自己的值）
cp .env.example .env.local

# 3. 起服务
npm run dev          # http://localhost:3000
```

`.env.local` 两个必填值来自 Supabase（拿法见 `部署教程.md` 第 1 步）：

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
```

数据库结构必须先建，否则注册会报 `relation "profiles" does not exist`：
把 `supabase/migrations/0001_init.sql` **整段**粘进 Supabase 后台 SQL Editor 执行一次。

## 二、目录结构

```
app/
  page.tsx                 行情总览（客户端拉 /api/market）
  login/page.tsx           登录（Supabase Auth）
  register/page.tsx        注册
  trade/page.tsx           模拟盘：开仓 / 持仓 / 平仓 / 自动结算
  import/page.tsx          一次性导入旧 localStorage
  status/page.tsx          功能状态表 + 公式 + 分档表（验收看这页）
  api/market/route.ts      行情代理（解决 CORS，15s 缓存）
  api/paper/open/route.ts  开仓（转发到 RPC）
  api/paper/settle/route.ts 按现价结算
  api/paper/close/route.ts 手动平仓
  api/import/route.ts      导入旧数据
lib/
  calc.ts                  ★ 全站唯一计算口径（强平/成本/风险/参数）
  types.ts                 共享类型
  market.ts                行情适配与内存缓存
  supabase/client.ts       浏览器客户端
  supabase/server.ts       服务端客户端（cookie 会话）
middleware.ts              受保护路由跳登录
supabase/migrations/0001_init.sql   建表 + RLS + 三个 RPC
scripts/selftest.ts        公式单元测试（21 条）
```

## 三、环境变量清单

| 变量 | 必填 | 放哪 | 说明 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 是 | 前端可见 | 项目 URL，公开无妨 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 是 | 前端可见 | 公开 key，受 RLS 保护 |
| `SUPABASE_SERVICE_ROLE_KEY` | P2 才用 | **只放 Vercel 环境变量** | 绝不能加 `NEXT_PUBLIC_` 前缀 |
| `MARKET_CACHE_SECONDS` | 否 | 服务端 | 默认 15 |

红线执行情况：service_role **不参与 P0 任何请求**。开仓/结算/平仓全部走用户 JWT 上下文里的 `security definer` RPC，`auth.uid()` 由 Supabase 校验，伪造不了。

## 四、数据库表结构

| 表 | 关键字段 | 用途 |
|---|---|---|
| `profiles` | id, nick, plan, watchlist(jsonb) | 用户档案与自选 |
| `paper_accounts` | user_id, equity, used_margin | 模拟账户，注册时自动建（初始 1000U） |
| `paper_orders` | sym, dir, lev, margin, entry, sl, tp, liq, status, pnl, close_reason, imported | 每笔仓位与结算结果 |
| `audit_logs` | user_id, action, payload, ts | 开仓/结算/导入全留痕 |
| `signals` | sym, strat, dir, state, ttl_bars | P1 用，已建表未写入 |
| `subscriptions` / `activations` / `payments` | — | P2 用 |
| `backtest_runs` | mode, params, rows | P1 用 |

三个 RPC 是全部写入口：

- `paper_open(...)`：`SELECT … FOR UPDATE` 锁账户行 → 校验权益>0、已用+本笔 ≤ 权益×90%、风险 ≤ 权益×2%、止损在强平线内 → 插单 → 更新 used_margin。**任一步失败整笔回滚。**
- `paper_settle(sym, mark)`：按服务端现价逐笔判强平/止损/止盈，写 pnl 与审计。
- `paper_close(id, price)`：手动市价平。

RLS：每张表只允许 `select` 自己的行；`insert/update` 对 anon/authenticated 全部关闭，只能走 RPC 或 service_role。

## 五、测试账号

P0 **不在代码里内置任何账号**（这是红线：禁止硬编码账号/口令）。测试账号在你自己的 Supabase 后台建一次：

1. Supabase 后台 → `Authentication` → `Users` → 右上角 `Add user`
2. Email：`test1@trendiq.demo`，Password：`TrendIQ-Test-2026`
3. 勾选 `Auto Confirm User`（跳过邮件确认）
4. 用这个账号在 `/login` 登录，自动获得 1000U 模拟权益

第二个账号照同样方式建 `test2@trendiq.demo`，用来验证跨设备/多用户隔离。

## 六、功能状态（三选一，没有第四种）

| 功能 | 状态 | 依据 |
|---|---|---|
| 注册 / 登录 | 真实可用 | Supabase Auth，bcrypt 加盐，JWT 存 cookie |
| 跨设备数据 | 真实可用 | 状态全在 Postgres |
| 行情总览 / K 线 | 真实可用 | 服务端代理 Binance，无数据卡片隐藏 |
| 开仓 / 锁余额 | 真实可用 | RPC 事务 + 90% 上限 + 2% 风险上限 |
| 爆仓 / 止盈 / 止损结算 | 真实可用 | 服务端现价触发，逐笔判 |
| 旧数据导入 | 真实可用 | 手动导出 JSON 上传；跨域不能自动读 |
| 18 套策略信号 | 未接入 | P1，P0 冻结，页面不出现假信号 |
| 回测引擎 | 未接入 | P1，逐根事件驱动 |
| 真实下单 | 未接入 | P2+，需服务端加密托管只读 Key |
| USDT 自动监听 | 未接入 | P2+，P0/P1 人工 TxID 审核 |
| 邮件验证码（自有域名） | 演示数据 | 用 Supabase 自带发信，受模板/域名限制 |

## 七、旧版 6 条缺陷在新工程的落点

| 旧缺陷 | 新工程做法 |
|---|---|
| tabbar 只在移动端、桌面无统一导航 | `components/Nav.tsx`：`md:hidden` 底栏 + `hidden md:flex` 侧栏，四个入口双端都到 |
| 行情缺数据仍留空白卡 | `/api/market` 只回成功标的，失败给一行错误说明，不渲染空卡 |
| 强平公式各处一套、阈值写死 40 | 统一到 `lib/calc.ts`，mmr 按名义分档查表，页面/接口/RPC 同一口径 |
| 余额不校验就能开仓 | `paper_open` RPC 锁行 + 权益>0 + ≤90% + 风险 ≤2% |
| 定时器重复注册、重复全量重渲染 | 每页单一 `setInterval`，`useEffect` cleanup 销毁；结算只更新列表不重建 DOM 树 |
| 回测抽样冒充全量 | 回测整块标"未接入"，P1 改成逐根事件驱动 + 前后段 + 样本外 |

## 八、自检命令

```bash
npm run build                                  # 必须 0 error
node --experimental-strip-types scripts/selftest.ts   # 必须 21 passed, 0 failed
```

单元测试覆盖：强平公式（多/空 × 10x/50x）、mmr 四档、5000U 名义往返成本 = 7U = 本金 14%、杠杆上限、90% 保证金上限、权益为负、风险超 2%、止损穿过强平、空单止损方向。

## 九、已知限制（如实写）

1. **跨域导入**：旧站在 doubao.link，新站在 Vercel，localStorage 不共享，只能手动导出 JSON（导入页给了可复制的 console 脚本）。
2. **行情只读现货**：合约标记价/资金费率未接入，强平按指数近似；P1 补 Gate `contracts` + `funding_rate`。
3. **结算靠前端触发**：Vercel 免费版不支持分钟级 cron，现靠页面每 12s 打一次 `/api/paper/settle`。P1 换 Supabase `pg_cron` 或 Vercel Cron（Pro）。
4. **mmr 是静态表**：生产要改成启动拉 `leverageBracket` 缓存。
5. **单实例内存缓存**：Vercel 多实例各自缓存 15s，行情可能短暂不一致，可接受。

## 十、下一步（等你确认再动）

P1 三件事按优先级：逐根事件驱动回测（先把"策略到底有没有正期望"钉死）→ 18 套信号落库 → 风控熔断。
