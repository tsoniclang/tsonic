import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let g = m.lock(); inc(g.value); }
function inc(x: mut<int32>): void { x += 1; }
export function main(): void {}