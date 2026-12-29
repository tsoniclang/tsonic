import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let a = m.lock(); a.foo; }
export function main(): void {}