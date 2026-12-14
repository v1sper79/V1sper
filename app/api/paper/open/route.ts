import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { mmrFor, notional, SET } from "@/lib/calc";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, code: "NO_AUTH" }, { status: 401 });

  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, code: "BAD_BODY" }, { status: 400 }); }

  const dir = b.dir === "short" ? "short" : "long";
  const lev = Number(b.lev), margin = Number(b.margin);
  const entry = Number(b.entry), sl = Number(b.sl), tp = Number(b.tp);
  if (!b.sym) return NextResponse.json({ ok: false, code: "NO_SYM" }, { status: 400 });
  if (!(lev >= 1 && lev <= SET.MAX_LEV)) return NextResponse.json({ ok: false, code: "BAD_LEV", msg: `杠杆需在 1-${SET.MAX_LEV}x` }, { status: 400 });
  if (!(margin > 0)) return NextResponse.json({ ok: false, code: "BAD_MARGIN", msg: "保证金必须大于 0" }, { status: 400 });
  if (!(entry > 0 && sl > 0 && tp > 0)) return NextResponse.json({ ok: false, code: "BAD_PRICE", msg: "价格无效" }, { status: 400 });

  const mmr = mmrFor(notional(margin, lev));
  const { data, error } = await sb.rpc("paper_open", {
    p_sym: b.sym, p_dir: dir, p_lev: lev, p_margin: margin,
    p_entry: entry, p_sl: sl, p_tp: tp, p_mmr: mmr,
  });

  if (error) return NextResponse.json({ ok: false, code: "RPC_ERROR", msg: error.message }, { status: 500 });
  return NextResponse.json(data ?? { ok: false, code: "NO_RESULT" });
}
