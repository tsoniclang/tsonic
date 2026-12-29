import { Mutex } from "common:mutex";
function f(m: Mutex<int32>, n: Mutex<int32>, b: boolean): void { let g = b ? m.lock() : n.lock(); }
export function main(): void {}