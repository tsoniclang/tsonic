import { Map } from "common:collections";
class Zero<T = int32> implements Clone { n: int32; constructor() { this.n = 3; } }
function f(xs: Slice<Zero>, m: Map<string, Zero>): int32 { return xs[0].n; }
export function run(): int32 { const xs: Zero[] = [new Zero()]; const m = new Map<string, Zero<int32>>(); return f(xs, m); }