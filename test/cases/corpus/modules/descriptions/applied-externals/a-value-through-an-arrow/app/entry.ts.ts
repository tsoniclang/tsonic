import { same } from "./native.ts";
function use(f: (n: int32) => int32): int32 { return f(1); }
export function run(): int32 { return use((n) => same(n)); }