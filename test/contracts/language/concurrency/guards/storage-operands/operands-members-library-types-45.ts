import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { let g = m.lock(); const h = move(g); }
export function main(): void {}