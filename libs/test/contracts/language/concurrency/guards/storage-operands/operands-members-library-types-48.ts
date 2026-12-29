import { Mutex } from "common:mutex";
function f(m: Mutex<int32 | null>): int32 { let g = m.lock(); g.value = 3; const n: int32 = g.value; return n; }
export function main(): void {}