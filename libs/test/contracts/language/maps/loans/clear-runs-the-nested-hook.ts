import { Map } from "common:collections";
class D { n: mut<uint32, n>; constructor(n: mut<uint32>) { this.n = n; } @drop close(this: mut<D>): void { this.n += 1; } }
export function run(): uint32 { let x: uint32 = 0; { let m = new Map<int32, D[]>(); m.set(1, [new D(x)]); m.clear(); m.set(1, [new D(x)]); } return x; }