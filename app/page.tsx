"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import Tag from "@/components/Tag";

type Tk = { sym: string; last: number; change: number; high: number; low: number; qv: number };

export default function Market() {
  const [list, setList] = useState<Tk[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ts, setTs] = useState<number>(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function load() {
    try {
      const r = await fetch("/api/market", { cache: "no-store" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "行情获取失败");
      setList(j.tickers || []);
      setTs(j.ts || Date.now());
      setErr(null);
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
  }

  useEffect(() => {
    load();
    timer.current = setInterval(load, 20000);   // 单一 timer，卸载即销毁
    return () => { if (timer.current) clearInterval(timer.current); };
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-5">
      <div className="flex items-center justify-between pb-4">
        <h1 className="text-xl font-semibold">行情总览</h1>
        <div className="flex items-center gap-2 text-[11px] text-dim">
          <Tag kind="real" />
          <span>{ts ? new Date(ts).toLocaleTimeString() : ""}</span>
        </div>
      </div>

      {err && (
        <div className="card mb-4 border-[#4D2428] text-sm text-down">
          行情源不可达：{err}。数据卡片已隐藏，不展示空白卡片。
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => (
          <Link key={t.sym} href={`/trade?sym=${t.sym}`} className="card hover:border-info">
            <div className="flex items-center justify-between">
              <span className="font-medium">{t.sym}/USDT</span>
              <span className={`text-sm tabular ${t.change >= 0 ? "text-up" : "text-down"}`}>
                {t.change >= 0 ? "+" : ""}{t.change.toFixed(2)}%
              </span>
            </div>
            <div className="mt-2 font-mono text-2xl tabular">{t.last.toFixed(4)}</div>
            <div className="mt-2 flex justify-between text-[11px] text-dim">
              <span>H {t.high.toFixed(2)}</span>
              <span>L {t.low.toFixed(2)}</span>
              <span>额 {(t.qv / 1e6).toFixed(1)}M</span>
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-2 text-xs text-dim">
        <Link href="/trade" className="btn btn-ghost">去模拟盘</Link>
        <Link href="/status" className="btn btn-ghost">功能与公式说明</Link>
      </div>

      <p className="mt-6 text-[11px] text-dim">数据来源 Binance 现货公开行情，经服务端代理，15 秒缓存。不构成投资建议。</p>
    </div>
  );
}
