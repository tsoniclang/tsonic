import { operators } from "lang:arithmetic";
class C { n: int32; constructor(n: int32) { this.n = n; } set(this: mut<C>, n: int32): void { this.n = n; } xs(this: C): int32 { return this.n; } }
class R { d: C[]; constructor() { this.d = [new C(1)]; } [operators.index](this: R, i: uint32): borrow<C, this> { return this.d[i]; } [operators.indexMut](this: mut<R>, i: uint32): mut<C, this> { return this.d[i]; } }
export function run(): int32 {
    const r = new R();
    r[0].set(3);
    return r[0].xs();
}
