import { Mutex, MutexGuard } from "common:mutex";
function f(m: Mutex<int32>): int32 { let g: MutexGuard<int32> = m.lock(); return g.value; }
export function main(): void {}