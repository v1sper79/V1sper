import { SET } from "./calc";

const memo = new Map<string, { t: number; v: any }>();
const TTL = (Number(process.env.MARKET_CACHE_SECONDS) || 15) * 1000;

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v as T;
  const v = await fn();
  memo.set(key, { t: Date.now(), v });
  return v;
}

const BIN = "https://data-api.binance.vision";

export async function getTicker(sym: string) {
  return cached(`tk:${sym}`, async () => {
    const r = await fetch(`${BIN}/api/v3/ticker/24hr?symbol=${sym}USDT`, { cache: "no-store" });
    if (!r.ok) throw new Error("ticker " + r.status);
    const t = await r.json();
    return {
      sym,
      last: +t.lastPrice,
      change: +t.priceChangePercent,
      high: +t.highPrice,
      low: +t.lowPrice,
      qv: +t.quoteVolume,
    };
  });
}

export async function getTickers(syms: string[]) {
  const out = await Promise.allSettled(syms.map((s) => getTicker(s)));
  return out.filter((x) => x.status === "fulfilled").map((x: any) => x.value);
}

export async function getKlines(sym: string, iv = "15m", limit = 300) {
  return cached(`kl:${sym}:${iv}:${limit}`, async () => {
    const r = await fetch(`${BIN}/api/v3/klines?symbol=${sym}USDT&interval=${iv}&limit=${limit}`, { cache: "no-store" });
    if (!r.ok) throw new Error("klines " + r.status);
    const rows = await r.json();
    return rows.map((k: any[]) => ({ t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }));
  });
}

export const SYMS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "ZEC"];

export function lastPriceOf(x: { last: number }) { return x.last; }
