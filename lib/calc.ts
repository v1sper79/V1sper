import type { Dir } from "./types";

/**
 * 全站唯一的交易口径。任何页面/接口必须调用这里，不许各写一套。
 * 依据：Binance / Gate USDT 永续公开规则；参数可在 SET 里覆盖，页面需展示当前取值。
 */

export const SET = {
  FEE_RATE: 0.0005,      // taker 单边 0.05%
  SLIP_BP: 0.0002,       // 单边滑点 2bp（0.02%）
  MAX_LEV: 50,
  MAX_RISK_PCT: 0.02,    // 单笔风险不超过权益 2%
  MAX_MARGIN_PCT: 0.9,   // 已用保证金不得超过权益 90%
};

/**
 * 维持保证金率分档（简化表）。
 * 来源：Binance USDT 永续 risk-limit 接口（BTC 0.4% 起，主流币 0.5% 起）。
 * 生产环境请改为启动时拉取 /fapi/v1/leverageBracket 并缓存 1 小时。
 */
export const MMR_TIERS: Array<{ upTo: number; mmr: number }> = [
  { upTo: 50000, mmr: 0.004 },
  { upTo: 250000, mmr: 0.005 },
  { upTo: 1000000, mmr: 0.01 },
  { upTo: 5000000, mmr: 0.025 },
  { upTo: Infinity, mmr: 0.05 },
];

export function mmrFor(notional: number): number {
  const t = MMR_TIERS.find((x) => notional <= x.upTo);
  return t ? t.mmr : 0.05;
}

export function notional(margin: number, lev: number): number {
  return margin * lev;
}

/** 往返成本（U）：手续费 + 滑点，各按名义收两次 */
export function roundTripCost(margin: number, lev: number) {
  const n = notional(margin, lev);
  const fee = n * SET.FEE_RATE * 2;
  const slip = n * SET.SLIP_BP * 2;
  return { notionalU: n, feeU: fee, slipU: slip, totalU: fee + slip };
}

/** 成本占本金百分比 */
export function costPctOfMargin(margin: number, lev: number): number {
  const c = roundTripCost(margin, lev);
  return (c.totalU / margin) * 100;
}

/**
 * 逐仓强平价。
 * 多单：liq = entry * (1 - 1/lev + mmr)
 * 空单：liq = entry * (1 + 1/lev - mmr)
 * 与交易所公式一致（简化未计逐档维持保证金分段与资金费）。
 */
export function liqPrice(dir: Dir, entry: number, lev: number, mmr: number): number {
  const k = 1 / lev;
  return dir === "long" ? entry * (1 - k + mmr) : entry * (1 + k - mmr);
}

/** 单笔风险（U）：以止损距离计，超过权益 2% 直接拒绝 */
export function riskOf(dir: Dir, entry: number, sl: number, notionalU: number) {
  const dist = Math.abs(entry - sl);
  if (!entry) return { pct: 0, u: 0 };
  return { pct: (dist / entry) * notionalU, u: (dist / entry) * notionalU };
}

/** 校验一份开仓意图，返回错误码或 null */
export function validateIntent(o: {
  dir: Dir; lev: number; margin: number; entry: number; sl: number; tp: number; equity: number; used: number;
}): { code: string; msg: string } | null {
  if (!isFinite(o.entry) || o.entry <= 0) return { code: "BAD_PRICE", msg: "入场价无效" };
  if (!isFinite(o.margin) || o.margin <= 0) return { code: "BAD_MARGIN", msg: "保证金必须大于 0" };
  if (o.lev < 1 || o.lev > SET.MAX_LEV) return { code: "BAD_LEV", msg: `杠杆需在 1-${SET.MAX_LEV}x` };
  if (o.equity <= 0) return { code: "EQUITY_NEG", msg: "权益为负或为零，禁止开仓" };
  if (o.used + o.margin > o.equity * SET.MAX_MARGIN_PCT)
    return { code: "INSUFFICIENT", msg: `可用保证金不足（已用 ${o.used.toFixed(2)}U，权益 ${o.equity.toFixed(2)}U）` };
  const mmr = mmrFor(notional(o.margin, o.lev));
  const liq = liqPrice(o.dir, o.entry, o.lev, mmr);
  if (o.dir === "long" && !(o.sl < o.entry && o.sl > liq)) return { code: "BAD_SL", msg: "多单止损必须低于入场价且高于强平价" };
  if (o.dir === "short" && !(o.sl > o.entry && o.sl < liq)) return { code: "BAD_SL", msg: "空单止损必须高于入场价且低于强平价" };
  if (o.dir === "long" && !(o.tp > o.entry)) return { code: "BAD_TP", msg: "多单止盈必须高于入场价" };
  if (o.dir === "short" && !(o.tp < o.entry)) return { code: "BAD_TP", msg: "空单止盈必须低于入场价" };
  const r = riskOf(o.dir, o.entry, o.sl, notional(o.margin, o.lev));
  if (r.u > o.equity * SET.MAX_RISK_PCT)
    return { code: "RISK_TOO_BIG", msg: `单笔风险 ${r.u.toFixed(2)}U 超过权益 ${(SET.MAX_RISK_PCT * 100).toFixed(0)}%` };
  return null;
}

export const FORMULA_DOC = [
  ["名义价值", "margin × lev"],
  ["往返成本", "名义 × 0.05% × 2 + 名义 × 2bp × 2"],
  ["成本占本金", "往返成本 / margin × 100%"],
  ["多单强平", "entry × (1 − 1/lev + mmr)"],
  ["空单强平", "entry × (1 + 1/lev − mmr)"],
  ["维持保证金率 mmr", "按名义档位查表（见 MMR_TIERS），非固定 0.5%"],
  ["单笔风险", "|entry − sl| / entry × 名义，不得超过权益 2%"],
];
