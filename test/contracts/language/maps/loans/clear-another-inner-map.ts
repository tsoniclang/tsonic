import { Map } from "common:collections";
class D { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
export function run(flag: boolean): int32 { let x = 0; let m = new Map<int32, D>(); m.set(1, new D(x)); let both = [move(m), new Map<int32, D>()]; both[1].clear(); x = 2; return both[0][1].n; }