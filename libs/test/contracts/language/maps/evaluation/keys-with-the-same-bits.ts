import { Set } from "common:collections";
function made(): uint32 { let a = new Set<int64>(); a.insert(-1); a.insert(4294967295); a.insert(4294967295); let b = new Set<uint64>(); b.insert(1); b.insert(4294967297); return a.len() * 10 + b.len(); }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }