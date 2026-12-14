"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { liqPrice, mmrFor, notional, costPctOfMargin, roundTripCost, SET } from "@/lib/calc";
import Tag from "@/components/Tag";

type Order = {
  id: string; sym: string; dir: "long" | "short"; lev: number; margin: number;
  entry: number; sl: number; tp: number; liq: number; status: "open" | "closed";
  pnl: number | null; close_reason: string | null; close_price: number | null;
  opened_at: string; closed_at: string | null;
};
type Acct = { equity: number; used_margin: number };

export default function Trade() {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [acct, setAcct] = useState<Acct | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sym, setSym] = useState("BTC");
  const [price, setPrice] = useState<number | null>(null);
  const [dir, setDir] = useState<"long" | "short">("long");
  const [lev, setLev] = useState(10);
  const [margin, setMargin] = useState(50);
  const [entry, setEntry] = useState("");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // ---- 单一定时器：既拉行情也触发结算，卸载统一销毁 ----
  async function tick() {
    try {
      const r = await fetch(`/api/market?sym=${sym}&iv=15m&limit=2`, { cache: "no-store" });
      const j = await r.json();
      if (j.ok && j.klines?.length) setPrice(j.klines[j.klines.length - 1].c);
    } catch {}
    try {
      const s = await fetch("/api/paper/settle", { method: "POST" });
      const sj = await s.json();
      if (sj.ok) {
        const m: Record<string, number> = {};
        for (const x of sj.marks || []) if (x.mark) m[x.sym] = x.mark;
        setMarks(m);
        if ((sj.marks || []).some((x: any) => x.closed?.length)) await refresh();
      }
    } catch {}
  }

  async function refresh() {
    const sb = createClient();
    const { data: u } = await sb.auth.getUser();
    setUid(u?.user?.id ?? null);
    if (!u?.user) return;
    const { data: a } = await sb.from("paper_accounts").select("equity, used_margin").single();
    if (a) setAcct({ equity: Number(a.equity), used_margin: Number(a.used_margin) });
    const { data: os } = await sb.from("paper_orders").select("*").order("opened_at", { ascending: false }).limit(60);
    if (os) setOrders(os as Order[]);
  }

  useEffect(() => {
    refresh();
    tick();
    timer.current = setInterval(tick, 12000);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sym]);

  // sym 变化或价格到来时，把入场价填成现价、止损止盈给合理默认
  useEffect(() => {
    if (!price) return;
    setEntry(price.toFixed(4));
    setSl((dir === "long" ? price * 0.985 : price * 1.015).toFixed(4));
    setTp((dir === "long" ? price * 1.03 : price * 0.97).toFixed(4));
  }, [price, dir]);

  const preview = useMemo(() => {
    const e = Number(entry), s = Number(sl), t = Number(tp);
    if (!(e > 0) || !(lev > 0) || !(margin > 0)) return null;
    const mmr = mmrFor(notional(margin, lev));
    const liq = liqPrice(dir, e, lev, mmr);
    const cost = roundTripCost(margin, lev);
    const riskU = Math.abs(e - s) / e * notional(margin, lev);
    return { mmr, liq, costPct: costPctOfMargin(margin, lev), costU: cost.totalU, riskU, riskPct: acct ? (riskU / acct.equity) * 100 : 0 };
  }, [entry, sl, tp, lev, margin, dir, acct]);

  async function open() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/paper/open", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sym, dir, lev, margin, entry: Number(entry), sl: Number(sl), tp: Number(tp) }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) { setMsg(`${j.code}: ${j.msg || ""}`); return; }
    setMsg(`已开仓，强平价 ${Number(j.liq).toFixed(4)}，单笔风险 ${Number(j.risk).toFixed(2)}U`);
    refresh();
  }

  async function close(id: string) {
    const r = await fetch("/api/paper/close", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
    });
    const j = await r.json();
    if (j.ok) { setMsg(`已平仓，盈亏 ${Number(j.pnl).toFixed(2)}U`); refresh(); }
    else setMsg(`${j.code || "失败"}`);
  }

  if (uid === null) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="card">
          <div className="pb-2 text-sm">模拟盘需要登录后使用（服务端记账，换设备数据不丢）。</div>
          <Link href="/login" className="btn btn-primary inline-block">去登录</Link>
        </div>
      </div>
    );
  }

  const openOrders = orders.filter((o) => o.status === "open");
  const closedOrders = orders.filter((o) => o.status === "closed");
  const free = acct ? acct.equity - acct.used_margin : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-5">
      <div className="flex items-center justify-between pb-4">
        <h1 className="text-xl font-semibold">模拟盘</h1>
        <div className="flex items-center gap-2 text-[11px] text-dim">
          <Tag kind="real" /><span>服务端记账 · 事务锁余额</span>
        </div>
      </div>

      {acct && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="card"><div className="text-[11px] text-dim">权益</div><div className="font-mono text-lg tabular">{acct.equity.toFixed(2)} U</div></div>
          <div className="card"><div className="text-[11px] text-dim">已用保证金</div><div className="font-mono text-lg tabular">{acct.used_margin.toFixed(2)} U</div></div>
          <div className="card"><div className="text-[11px] text-dim">可用</div><div className={`font-mono text-lg tabular ${free < 0 ? "text-down" : "text-up"}`}>{free.toFixed(2)} U</div></div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 开仓 */}
        <div className="card">
          <div className="pb-3 text-sm font-medium">开仓</div>
          <div className="grid grid-cols-2 gap-2">
            <select className="input" value={sym} onChange={(e) => setSym(e.target.value)}>
              {["BTC","ETH","SOL","BNB","XRP","DOGE","ADA","ZEC"].map((s) => <option key={s} value={s}>{s}/USDT</option>)}
            </select>
            <select className="input" value={dir} onChange={(e) => setDir(e.target.value as any)}>
              <option value="long">做多</option>
              <option value="short">做空</option>
            </select>
            <label className="text-xs text-dim">杠杆 x
              <input className="input mt-1" type="number" min={1} max={SET.MAX_LEV} value={lev} onChange={(e) => setLev(Number(e.target.value))} />
            </label>
            <label className="text-xs text-dim">保证金 U
              <input className="input mt-1" type="number" min={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} />
            </label>
            <label className="text-xs text-dim">入场价
              <input className="input mt-1" value={entry} onChange={(e) => setEntry(e.target.value)} />
            </label>
            <label className="text-xs text-dim">现价
              <div className="input mt-1 flex items-center text-dim">{price ? price.toFixed(4) : "…"}</div>
            </label>
            <label className="text-xs text-dim">止损
              <input className="input mt-1" value={sl} onChange={(e) => setSl(e.target.value)} />
            </label>
            <label className="text-xs text-dim">止盈
              <input className="input mt-1" value={tp} onChange={(e) => setTp(e.target.value)} />
            </label>
          </div>

          {preview && (
            <div className="mt-3 rounded-lg bg-[#0E1319] p-3 text-[11px] leading-5 text-dim">
              <div>名义 <span className="text-txt tabular">{preview.liq ? notional(margin, lev).toFixed(0) : 0} U</span>
                · 维持保证金率 <span className="text-txt tabular">{(preview.mmr * 100).toFixed(2)}%</span></div>
              <div>强平价 <span className={`tabular ${dir === "long" ? "text-down" : "text-up"}`}>{preview.liq.toFixed(4)}</span>
                （{dir === "long" ? "entry×(1−1/lev+mmr)" : "entry×(1+1/lev−mmr)"}）</div>
              <div>往返成本 <span className="text-txt tabular">{preview.costU.toFixed(2)} U</span>
                =<span className="text-txt tabular"> {preview.costPct.toFixed(1)}%</span> 本金</div>
              <div>单笔风险 <span className="text-txt tabular">{preview.riskU.toFixed(2)} U</span>
                {acct && <>（占权益 {preview.riskPct.toFixed(2)}%，上限 2%）</>}</div>
            </div>
          )}

          <button className="btn btn-primary mt-3 w-full" disabled={busy} onClick={open}>开仓（服务端校验并锁余额）</button>
          {msg && <div className="mt-2 text-[11px] text-dim">{msg}</div>}
        </div>

        {/* 持仓 */}
        <div className="card">
          <div className="pb-3 text-sm font-medium">持仓 {openOrders.length}</div>
          {openOrders.length === 0 && <div className="text-xs text-dim">暂无持仓。结算按现价对比止盈/止损/强平线，命中即平。</div>}
          <div className="space-y-2">
            {openOrders.map((o) => (
              <div key={o.id} className="rounded-lg border border-line p-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{o.sym} <span className={o.dir === "long" ? "text-up" : "text-down"}>{o.dir === "long" ? "多" : "空"} {o.lev}x</span></span>
                  <button className="btn btn-ghost !px-2 !py-1 text-[11px]" onClick={() => close(o.id)}>市价平</button>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-x-3 text-[11px] text-dim">
                  <span>入场 <span className="tabular text-txt">{o.entry}</span></span>
                  <span>标记 <span className="tabular text-txt">{(marks[o.sym] ?? o.entry).toFixed(4)}</span></span>
                  <span>强平 <span className="tabular text-down">{o.liq}</span></span>
                  <span>保证金 <span className="tabular text-txt">{o.margin}U</span></span>
                  <span>止损 <span className="tabular">{o.sl}</span></span>
                  <span>止盈 <span className="tabular">{o.tp}</span></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 历史 */}
      <div className="card mt-4">
        <div className="pb-3 text-sm font-medium">已平仓 {closedOrders.length}</div>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {closedOrders.map((o) => (
            <div key={o.id} className="flex items-center justify-between border-b border-line py-1.5 text-[11px]">
              <span>{o.sym} {o.dir === "long" ? "多" : "空"} {o.lev}x</span>
              <span className="text-dim">{o.close_reason}</span>
              <span className="tabular">{o.close_price?.toFixed(4)}</span>
              <span className={`tabular ${(o.pnl || 0) >= 0 ? "text-up" : "text-down"}`}>{(o.pnl || 0) >= 0 ? "+" : ""}{(o.pnl || 0).toFixed(2)}U</span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 text-[11px] leading-5 text-dim">
        结算规则：每 12 秒用服务端现价触发一次 `paper_settle`，命中止损/止盈按该价成交，跌破强平线按强平价成交且该笔保证金计为全损；每笔按往返手续费 0.05%×2 + 滑点 2bp×2 扣成本。不构成投资建议。
      </p>
    </div>
  );
}
