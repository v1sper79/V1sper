import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getTicker } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sb = await createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, code: "NO_AUTH" }, { status: 401 });

  const { data: rows, error } = await sb
    .from("paper_orders")
    .select("sym")
    .eq("user_id", user.id)
    .eq("status", "open");
  if (error) return NextResponse.json({ ok: false, code: "DB", msg: error.message }, { status: 500 });

  const syms = Array.from(new Set((rows || []).map((r: any) => r.sym)));
  const results: any[] = [];
  for (const s of syms) {
    try {
      const tk = await getTicker(s as string);
      const { data } = await sb.rpc("paper_settle", { p_sym: s, p_mark: tk.last });
      if (data?.ok) results.push({ sym: s, mark: tk.last, closed: data.closed });
    } catch (e: any) {
      results.push({ sym: s, error: String(e?.message || e) });
    }
  }
  return NextResponse.json({ ok: true, marks: results });
}
