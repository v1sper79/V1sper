"use client";
import { useState } from "react";
import Tag from "@/components/Tag";

export default function ImportPage() {
  const [txt, setTxt] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(payload: any) {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/import", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) { setMsg(`${j.code}：导入失败`); return; }
    setMsg(`导入完成：自选 ${j.watch} 个，历史单 ${j.inserted} 条，跳过 ${j.skipped} 条。`);
  }

  async function fromText() {
    try {
      const j = JSON.parse(txt);
      await run(j);
    } catch { setMsg("JSON 解析失败，请检查格式"); }
  }

  function fromFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try { run(JSON.parse(String(rd.result))); } catch { setMsg("文件不是合法 JSON"); }
    };
    rd.readAsText(f);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-5">
      <div className="flex items-center justify-between pb-4">
        <h1 className="text-xl font-semibold">一次性导入旧数据</h1>
        <Tag kind="real" />
      </div>

      <div className="card mb-4 text-xs leading-6 text-dim">
        <div className="pb-2 text-sm text-txt">为什么不能自动读？</div>
        旧站部署在 <span className="text-txt">doubao.link</span> 域名，新站在 Vercel 域名，浏览器 localStorage 跨域不共享，脚本无法直接读取。
        需要你在旧站手动导出一次 JSON，再在这里导入。只导入<b className="text-txt">自选</b>与<b className="text-txt">模拟盘记录</b>；旧回测结论不导入，由新引擎重算。
      </div>

      <div className="card mb-4">
        <div className="pb-2 text-sm font-medium">导出步骤（在旧站操作一次）</div>
        <ol className="list-decimal space-y-1 pl-5 text-xs leading-6 text-dim">
          <li>用手机/电脑打开旧站，登录你的旧账号。</li>
          <li>电脑浏览器按 F12 打开 Console（手机端可跳过，用电脑）。</li>
          <li>粘贴并回车执行下面的代码，会自动复制到剪贴板：</li>
        </ol>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-[#0E1319] p-3 text-[11px] text-dim">{`(()=>{const u=JSON.parse(localStorage.getItem('tiq.session')||'{}').uid||'';
const p=JSON.parse(localStorage.getItem('tiq.paper.'+u)||'{"open":[],"closed":[]}');
const w=JSON.parse(localStorage.getItem('tiq.watch')||'[]');
const out={watch:w, orders:[...(p.open||[]),...(p.closed||[])].map(o=>({sym:o.sym||o.s,dir:o.dir,lev:o.lev,margin:o.margin||o.m,entry:o.entry||o.e,sl:o.sl,tp:o.tp,liq:o.liq,upnl:o.upnl}))};
copy(JSON.stringify(out));
console.log('已复制',out)})()`}</pre>
      </div>

      <div className="card">
        <div className="pb-2 text-sm font-medium">粘贴或上传</div>
        <textarea className="input h-40 font-mono text-[11px]" placeholder='{"watch":["BTC","ETH"],"orders":[...]}'
          value={txt} onChange={(e) => setTxt(e.target.value)} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={busy || !txt} onClick={fromText}>{busy ? "导入中…" : "导入"}</button>
          <label className="btn btn-ghost cursor-pointer">
            选择 JSON 文件
            <input type="file" accept=".json,application/json" className="hidden" onChange={fromFile} />
          </label>
        </div>
        {msg && <div className="mt-3 text-xs text-dim">{msg}</div>}
      </div>

      <p className="mt-4 text-[11px] leading-5 text-dim">
        导入的旧持仓一律记为「已平仓 · imported」，不写入权益，避免历史脏数据污染新账本。幂等性：重复导入会产生重复历史行，请在导入后确认一次。
      </p>
    </div>
  );
}
