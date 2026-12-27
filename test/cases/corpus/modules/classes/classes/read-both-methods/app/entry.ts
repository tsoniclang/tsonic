import { Stats } from "files";
export function f(): float64 { const s = new Stats("a"); return s.size() + s.time("utc"); }