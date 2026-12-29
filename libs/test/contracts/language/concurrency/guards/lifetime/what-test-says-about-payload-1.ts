import { Mutex } from "common:mutex";
function f(m: Mutex<int32 | null>): int32 { let g = m.lock(); if (g.value !== null) { return g.value; } return 1; }
export function main(): void {}