import { Mutex } from "common:mutex";
function f(m: Mutex<int32>, q: boolean): void { if (q) { let a = m.lock(); } let b = m.lock(); }
export function main(): void {}