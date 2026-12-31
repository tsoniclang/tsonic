import { comptime, where } from "lang:comptime";
function inRange(n: int32, lo: int32, hi: int32): boolean { return lo <= n && n <= hi; }
type Between<Low extends comptime<int32>, High extends comptime<int32>> = int32 & where<inRange, _, Low, High>;
export function run(): int32 { const m: Between<1, 12> = Between<1, 12>(5); return int32(m); }
