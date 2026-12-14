"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Register() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true); setMsg(null);
    if (pwd.length < 8) { setBusy(false); setMsg("密码至少 8 位"); return; }
    const sb = createClient();
    const { error } = await sb.auth.signUp({ email, password: pwd });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setOk(true);
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="pb-1 text-xl font-semibold">注册</h1>
      <p className="pb-6 text-xs text-dim">
        注册后自动创建模拟账户（初始权益 1000 U）。若项目开启了邮箱确认，需要先去邮箱点确认链接才能登录。
      </p>
      {ok ? (
        <div className="card text-sm">
          注册请求已提交。若开启了邮箱确认，请查收邮件并点击确认链接，然后
          <Link href="/login" className="ml-1 text-info">去登录</Link>。
        </div>
      ) : (
        <div className="space-y-3">
          <input className="input" placeholder="邮箱" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <input className="input" type="password" placeholder="密码（≥8 位）" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" />
          <button className="btn btn-primary w-full" disabled={busy} onClick={go}>{busy ? "提交中…" : "注册"}</button>
          {msg && <div className="text-xs text-down">{msg}</div>}
          <div className="pt-2 text-xs text-dim">
            已有账号？<Link href="/login" className="text-info">登录</Link>
          </div>
        </div>
      )}
    </div>
  );
}
