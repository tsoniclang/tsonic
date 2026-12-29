import { Mutex } from "common:mutex";
function read(m: Mutex<int32 | null>): int32 { let g = m.lock(); if (g.value !== null) return g.value; return 1; }
export function run(): int32 { return read(new Mutex<int32 | null>(7)) * 10 + read(new Mutex<int32 | null>(null)); }