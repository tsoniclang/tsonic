import { comptime, where } from "lang:comptime";
function matches(left: int32, right: int32): boolean { return left === right; }
type Same = int32 & where<matches, _, _>;
function next(n: mut<int32>): int32 { n += 1; return n; }
export function run(): int32 { let n: int32 = 0; const m = Same(next(n)); return n + int32(m); }
