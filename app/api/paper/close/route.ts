import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getTicker } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, code: "NO_AUTH" }, { status: 401 });

  const b = await req.json().catch(() => null);
  if (!b?.id) return NextResponse.json({ ok: false, code: "NO_ID" }, { status: 400 });

  const { data: od } = await sb.from("paper_orders").select("sym").eq("id", b.id).eq("user_id", user.id).maybeSingle();
  if (!od) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });

  const tk = await getTicker(od.sym);
  const { data, error } = await sb.rpc("paper_close", { p_id: b.id, p_price: tk.last });
  if (error) return NextResponse.json({ ok: false, code: "RPC", msg: error.message }, { status: 500 });
  return NextResponse.json(data ?? { ok: false });
}
