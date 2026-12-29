import { Mutex } from "common:mutex";
async function f(m: Mutex<int32>): Task<void> { let g = m.lock(); g.value = 1; }
export function main(): void {}