import Tag from "@/components/Tag";
import { FORMULA_DOC, MMR_TIERS, SET } from "@/lib/calc";

const ROWS: Array<[string, "real" | "demo" | "off", string]> = [
  ["注册 / 登录", "real", "Supabase Auth，密码 bcrypt 加盐，会话 JWT 存 httpOnly cookie，跨设备一致"],
  ["跨设备数据", "real", "账户、订单、自选全部落 Postgres，换设备登录即见"],
  ["行情总览 / K 线代理", "real", "服务端代理 Binance 公开行情，解决 CORS，15 秒缓存"],
  ["模拟开仓", "real", "RPC 内 SELECT … FOR UPDATE 锁账户行，校验权益与可用保证金后原子写入"],
  ["爆仓 / 止盈 / 止损结算", "real", "按服务端现价触发 paper_settle，逐笔判定并写审计日志"],
  ["一次性导入旧数据", "real", "手动导出 JSON 后上传；只导自选与历史单"],
  ["旧站 localStorage 自动迁移", "off", "跨域无法读取，只能手动导出（见导入页步骤）"],
  ["18 套策略实时信号", "off", "P1 接入，P0 冻结；页面不展示假信号"],
  ["逐根事件驱动回测", "off", "P1，需服务端跑批与样本外分段"],
  ["真实下单 / 交易所 API", "off", "P2+，需服务端加密托管只读 Key 与独立风控"],
  ["USDT 自动链上监听", "off", "P2+，P0/P1 只做人工 TxID 审核"],
  ["激活码签发 / 订阅后台", "off", "P2，服务端生成，不留站长口令"],
  ["跨设备推送", "off", "P2+，需 APNs / FCM 与设备令牌表"],
  ["邮件验证码", "demo", "用 Supabase 自带邮件，模板与发信域受限；自有域名发信属 P2"],
];

export default function Status() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-5">
      <h1 className="pb-1 text-xl font-semibold">功能状态与技术口径</h1>
      <p className="pb-4 text-xs text-dim">每个功能只有三种状态：真实可用 / 演示数据 / 未接入。没有第四种。</p>

      <div className="card mb-4 overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead className="bg-[#0E1319] text-dim">
            <tr><th className="p-2 text-left">功能</th><th className="p-2 text-left">状态</th><th className="p-2 text-left">说明</th></tr>
          </thead>
          <tbody>
            {ROWS.map(([n, k, d]) => (
              <tr key={n} className="border-t border-line">
                <td className="whitespace-nowrap p-2">{n}</td>
                <td className="p-2"><Tag kind={k} /></td>
                <td className="p-2 text-dim">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card mb-4">
        <div className="pb-2 text-sm font-medium">计算口径（全站唯一来源：lib/calc.ts）</div>
        <table className="w-full text-xs">
          <tbody>
            {FORMULA_DOC.map(([k, v]) => (
              <tr key={k} className="border-t border-line">
                <td className="w-40 p-2 align-top text-dim">{k}</td>
                <td className="p-2 font-mono">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pt-3 text-[11px] leading-5 text-dim">
          当前参数：手续费 {SET.FEE_RATE * 100}% 单边，滑点 {SET.SLIP_BP * 100}bp 单边，最大杠杆 {SET.MAX_LEV}x，
          单笔风险上限 {SET.MAX_RISK_PCT * 100}% 权益，已用保证金上限 {SET.MAX_MARGIN_PCT * 100}% 权益。
        </div>
      </div>

      <div className="card mb-4">
        <div className="pb-2 text-sm font-medium">维持保证金率分档（强平价用哪一档由名义价值决定）</div>
        <table className="w-full text-xs">
          <thead className="text-dim"><tr><th className="p-1 text-left">名义价值上限</th><th className="p-1 text-left">mmr</th></tr></thead>
          <tbody>
            {MMR_TIERS.map((t) => (
              <tr key={String(t.upTo)} className="border-t border-line">
                <td className="p-1.5">{t.upTo === Infinity ? "以上" : `${t.upTo.toLocaleString()} U`}</td>
                <td className="p-1.5 tabular">{(t.mmr * 100).toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pt-3 text-[11px] text-dim">
          来源 Binance USDT 永续 risk-limit 简化表。生产环境应改为启动时拉 leverageBracket 接口缓存，而不是写死。
        </div>
      </div>

      <div className="card">
        <div className="pb-2 text-sm font-medium">数据表</div>
        <div className="grid gap-2 text-[11px] leading-5 text-dim sm:grid-cols-2">
          <div>profiles · 昵称、套餐、自选</div>
          <div>paper_accounts · 权益、已用保证金</div>
          <div>paper_orders · 单笔仓位与结算结果</div>
          <div>audit_logs · 开仓/结算/导入全留痕</div>
          <div>signals · P1 信号（已建表未写入）</div>
          <div>payments / activations / subscriptions · P2</div>
        </div>
        <div className="pt-3 text-[11px] text-dim">
          RLS：每张表只允许 select 自己的行；所有写入走 security definer 的 RPC，前端拿不到直接写权限。
        </div>
      </div>

      <p className="mt-5 text-[11px] text-dim">不构成投资建议。模拟盘与真实交易的成本结构一致，但无真实成交与滑点分布差异。</p>
    </div>
  );
}
