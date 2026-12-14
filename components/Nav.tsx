"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "行情", icon: "◧" },
  { href: "/trade", label: "模拟盘", icon: "▤" },
  { href: "/import", label: "导入", icon: "⇩" },
  { href: "/status", label: "状态", icon: "◎" },
];

export default function Nav() {
  const p = usePathname();
  const isOn = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));

  return (
    <>
      {/* 桌面侧栏：>=768px 显示，移动端隐藏 */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen w-52 flex-col border-r border-line bg-panel px-3 py-4 gap-1">
        <div className="px-2 pb-3 text-lg font-semibold">Trend IQ</div>
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href}
            className={`rounded-lg px-3 py-2 text-sm ${isOn(it.href) ? "bg-[#18202B] text-txt" : "text-dim hover:text-txt"}`}>
            <span className="mr-2 opacity-60">{it.icon}</span>{it.label}
          </Link>
        ))}
        <div className="mt-auto px-2 text-[11px] leading-5 text-dim">
          P0 · 不构成投资建议
        </div>
      </aside>

      {/* 移动底栏：<768px 显示，桌面隐藏 */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${isOn(it.href) ? "text-info" : "text-dim"}`}>
            <span className="text-base leading-none">{it.icon}</span>{it.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
