import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { const a = m.lock(1); }
export function main(): void {}