export type Dir = "long" | "short";

export interface Order {
  id: string;
  sym: string;
  dir: Dir;
  lev: number;
  margin: number;
  entry: number;
  sl: number;
  tp: number;
  liq: number;
  status: "open" | "closed";
  pnl: number | null;
  close_reason: string | null;
  close_price: number | null;
  opened_at: string;
  closed_at: string | null;
}

export interface Account {
  equity: number;
  used_margin: number;
  free: number;
}
