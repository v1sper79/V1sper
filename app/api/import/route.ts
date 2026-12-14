import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * 一次性导入：只接收旧 localStorage 里的「自选」与「模拟盘记录」。
 * 旧回测结论一律不导入（由新引擎重算），open 状态的旧单一律标记为已平仓且不计权益，
 * 避免把历史脏数据写进新账本。
 */
export async function POST(req: Request) {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, code: "NO_AUTH" }, { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ ok: false, code: "BAD_BODY" }, { status: 400 });

  const watch: string[] = Array.isArray(b.watch) ? b.watch.slice(0, 50).map(String) : [];
  const list: any[] = Array.isArray(b.orders) ? b.orders.slice(0, 300) : [];

  if (watch.length) {
    await sb.from("profiles").update({ watchlist: watch }).eq("id", user.id);
  }

  let inserted = 0, skipped = 0;
  for (const o of list) {
    const dir = o.dir === "short" ? "short" : "long";
    const lev = Number(o.lev), margin = Number(o.margin), entry = Number(o.entry);
    if (!(lev > 0 && margin > 0 && entry > 0)) { skipped++; continue; }
    const pnl = Number.isFinite(Number(o.upnl)) ? Number(o.upnl) : 0;
    const { error } = await sb.from("paper_orders").insert({
      user_id: user.id, sym: String(o.sym || "BTC"), dir, lev, margin,
      entry, sl: Number(o.sl) || entry * (dir === "long" ? 0.98 : 1.02),
      tp: Number(o.tp) || entry * (dir === "long" ? 1.02 : 0.98),
      liq: Number(o.liq) || entry * (dir === "long" ? 0.95 : 1.05),
      status: "closed", pnl, close_reason: "imported", close_price: entry,
      imported: true, closed_at: new Date().toISOString(),
    });
    if (error) skipped++; else inserted++;
  }

  await sb.from("audit_logs").insert({
    user_id: user.id, action: "import_local",
    payload: { watch: watch.length, inserted, skipped },
  });

  return NextResponse.json({ ok: true, watch: watch.length, inserted, skipped });
}
