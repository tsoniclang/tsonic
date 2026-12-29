import { Mutex } from "common:mutex";
function change(m: Mutex<int32>): int32 { let g = m.lock(); g.value += 2; return g.value; }
export function run(): int32 { const m = new Mutex<int32>(3); return change(m) * 10 + change(m); }