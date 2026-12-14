import { liqPrice, mmrFor, notional, roundTripCost, costPctOfMargin, validateIntent, SET } from "../lib/calc.ts";

let pass = 0, fail = 0;
function eq(name: string, got: number, want: number, tol = 1e-9) {
  const ok = Math.abs(got - want) <= tol;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  got=${got} want=${want}`);
  ok ? pass++ : fail++;
}
function code(name: string, got: any, want: any) {
  const ok = got === want;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  got=${got} want=${want}`);
  ok ? pass++ : fail++;
}

eq("long liq 100/10x/0.4%", liqPrice("long", 100, 10, 0.004), 90.4, 1e-9);
eq("short liq 100/10x/0.4%", liqPrice("short", 100, 10, 0.004), 109.6, 1e-9);
eq("long liq 100/50x/0.4%", liqPrice("long", 100, 50, 0.004), 98.4, 1e-9);
eq("short liq 100/50x/0.4%", liqPrice("short", 100, 50, 0.004), 101.6, 1e-9);

eq("mmr 5k", mmrFor(5000), 0.004);
eq("mmr 100k", mmrFor(100000), 0.005);
eq("mmr 300k", mmrFor(300000), 0.01);
eq("mmr 10M", mmrFor(1e7), 0.05);

eq("notional 50@100x", notional(50, 100), 5000);
const c = roundTripCost(50, 100);
eq("fee 5000名义", c.feeU, 5);
eq("slip 5000名义", c.slipU, 2);
eq("total", c.totalU, 7);
eq("cost% of margin", costPctOfMargin(50, 100), 14, 1e-9);

code("lev 100 拒绝", validateIntent({ dir:"long", lev:100, margin:50, entry:100, sl:98, tp:104, equity:1000, used:0 })?.code, "BAD_LEV");
code("保证金超90%拒绝", validateIntent({ dir:"long", lev:10, margin:950, entry:100, sl:98, tp:104, equity:1000, used:0 })?.code, "INSUFFICIENT");
code("权益为0拒绝", validateIntent({ dir:"long", lev:10, margin:50, entry:100, sl:98, tp:104, equity:0, used:0 })?.code, "EQUITY_NEG");
code("风险超2%拒绝", validateIntent({ dir:"long", lev:5, margin:50, entry:100, sl:88, tp:104, equity:1000, used:0 })?.code, "RISK_TOO_BIG");
code("止损穿过强平拒绝", validateIntent({ dir:"long", lev:50, margin:50, entry:100, sl:98.3, tp:104, equity:1000, used:0 })?.code, "BAD_SL");
code("正常单通过", validateIntent({ dir:"long", lev:10, margin:50, entry:100, sl:98, tp:104, equity:1000, used:0 }), null);
code("空单止损方向错", validateIntent({ dir:"short", lev:10, margin:50, entry:100, sl:98, tp:96, equity:1000, used:0 })?.code, "BAD_SL");

eq("MAX_LEV", SET.MAX_LEV, 50);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
