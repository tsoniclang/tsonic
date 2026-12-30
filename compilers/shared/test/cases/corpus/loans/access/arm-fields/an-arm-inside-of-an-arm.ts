class A { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
type Inner = { u: A | B, n: int32 };
type Outer = { inner: Inner | null, m: int32 };
function change(o: mut<Outer>): int32 {
    if (o.inner === null) return 0;
    if (!is<A>(o.inner.u)) return 1;
    let p: mut<int32> = o.inner.u.x;
    let q: mut<int32> = o.inner.u.y;
    let r: mut<int32> = o.inner.n;
    p = p + 1;
    q = q + p;
    r = r + q;
    return p * 100 + q * 10 + r;
}
export function run(): int32 {
    let o: Outer = { inner: { u: new A(1, 2), n: 3 }, m: 1 };
    return change(o);
}
