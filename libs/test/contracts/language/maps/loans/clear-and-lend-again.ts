import { Map } from "common:collections";
class D { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
export function run(): uint32 { let x = 0; let m = new Map<int32, D>(); m.set(1, new D(x)); m.clear(); m.set(1, new D(x)); return m.len(); }