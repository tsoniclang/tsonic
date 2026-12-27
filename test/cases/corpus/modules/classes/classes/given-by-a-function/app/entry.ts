import { Stats, stat } from "files";
export function f(): float64 { const s: Stats = stat("a"); const t = s; return s.size() + t.size(); }