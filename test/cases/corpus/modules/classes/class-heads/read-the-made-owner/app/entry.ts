import { Stats } from "files";
export function run(): float64 { const s = new Stats("file"); return s.size(); }