import { Mutex } from "common:mutex";
function see(n: int32): int32 { return n; }
function f(m: Mutex<int32>): void { let a = (m.lock()); see(m.lock().value); }
export function main(): void {}