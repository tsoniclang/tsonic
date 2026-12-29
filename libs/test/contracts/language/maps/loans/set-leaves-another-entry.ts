import { Map } from "common:collections";
class D { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
export function run(flag: boolean): int32 { let x = 0; let m = new Map<int32, D>(); m.set(1, new D(x)); let y = 1; let z = 2; m.set(2, new D(y)); m.set(2, new D(z)); x = 2; return m[1].n; }