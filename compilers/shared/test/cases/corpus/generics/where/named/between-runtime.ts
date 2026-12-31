import { comptime, where } from "lang:comptime";
function valid(low: int32, n: int32, high: int32): boolean { return n >= low && n <= high; }
type Between<L extends comptime<int32>, H extends comptime<int32>> = int32 & where<valid, L, _, H>;
export function run(n: int32): string {
    try { return `${Between<1, 12>(n)}`; }
    catch (error) { return error.message; }
}
