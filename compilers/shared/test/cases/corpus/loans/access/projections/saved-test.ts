import { operators } from "lang:arithmetic";
class C { n: int32; constructor(n: int32) { this.n = n; } set(this: mut<C>, n: int32): void { this.n = n; } xs(this: C): int32 { return this.n; } }
class G<T> { c: T; constructor(c: owned<T>) { this.c = move(c); } [operators.deref](this: G<T>): borrow<T, this> { return this.c; } [operators.derefMut](this: mut<G<T>>): mut<T, this> { return this.c; } }
export function run(): int32 {
    let g = new G<C | null>(new C(1));
    const v = g.value;
    if (v !== null) return v.xs();
    return 0;
}
