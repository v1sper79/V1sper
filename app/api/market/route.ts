import { NextRequest, NextResponse } from "next/server";
import { getTickers, getKlines, SYMS } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sym = req.nextUrl.searchParams.get("sym");
  const iv = req.nextUrl.searchParams.get("iv") || "15m";
  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") || 300), 1000);
  try {
    if (sym) {
      const kl = await getKlines(sym, iv, limit);
      return NextResponse.json({ ok: true, sym, iv, klines: kl });
    }
    const tk = await getTickers(SYMS);
    return NextResponse.json({ ok: true, tickers: tk, ts: Date.now() });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message || e) }, { status: 502 });
  }
}
