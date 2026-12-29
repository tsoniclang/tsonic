import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { for (let g = m.lock(); true; ) {} }
export function main(): void {}