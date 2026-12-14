"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function go() {
    setBusy(true); setMsg(null);
    const sb = createClient();
    const { error } = await sb.auth.signInWithPassword({ email, password: pwd });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    router.push("/trade");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <h1 className="pb-1 text-xl font-semibold">登录</h1>
      <p className="pb-6 text-xs text-dim">账号由 Supabase Auth 托管，密码以 bcrypt 加盐存储，服务端不保存明文。</p>
      <div className="space-y-3">
        <input className="input" placeholder="邮箱" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input className="input" type="password" placeholder="密码" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="current-password" />
        <button className="btn btn-primary w-full" disabled={busy} onClick={go}>{busy ? "登录中…" : "登录"}</button>
        {msg && <div className="text-xs text-down">{msg}</div>}
        <div className="pt-2 text-xs text-dim">
          没有账号？<Link href="/register" className="text-info">注册</Link>
        </div>
      </div>
    </div>
  );
}
