import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let a = m.lock(); const b = a; }
export function main(): void {}