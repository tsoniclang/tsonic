import { Stats } from "files";
class Row { s: Stats | null; constructor(s: Stats) { this.s = s; } }
export function f(s: Stats): float64 { const r = new Row(s); const t = r.s; return t === null ? 0.0 : t.size(); }