import { Mutex } from "common:mutex";
function see(n: int32): int32 { return n; }
function f(m: Mutex<int32>): void { let a = m.lock(); a.value = 2; see(a.value); a.value += 1; }
export function main(): void {}