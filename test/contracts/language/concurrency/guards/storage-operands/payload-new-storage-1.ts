import { Mutex } from "common:mutex";
function f(m: Mutex<uint8>): void { let g = m.lock(); g.value = 3; }
export function main(): void {}