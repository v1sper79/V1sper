const MAP: Record<string, string> = {
  real: "bg-[#12311F] text-up border-[#1E4D33]",
  demo: "bg-[#33280F] text-[#E0A83B] border-[#4D3C16]",
  off: "bg-[#2E1618] text-down border-[#4D2428]",
};
export default function Tag({ kind }: { kind: "real" | "demo" | "off" }) {
  const txt = kind === "real" ? "真实可用" : kind === "demo" ? "演示数据" : "未接入";
  return <span className={`rounded border px-1.5 py-0.5 text-[10px] ${MAP[kind]}`}>{txt}</span>;
}
