import { operators } from "lang:arithmetic";
class C { n: int32; constructor(n: int32) { this.n = n; } set(this: mut<C>, n: int32): void { this.n = n; } xs(this: C): int32 { return this.n; } }
class G { c: C; constructor(c: owned<C>) { this.c = move(c); } [operators.deref](this: G): borrow<C, this> { return this.c; } [operators.derefMut](this: mut<G>): mut<C, this> { return this.c; } }
class Box { g: G; constructor() { this.g = new G(new C(1)); } }
export function run(): int32 {
    const b = new Box();
    b.g.value.set(3);
    return b.g.value.xs();
}
