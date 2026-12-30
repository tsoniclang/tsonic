class A { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
type C = { n: int32 };
type D = { a: int32, v: C };
function pick(c: mut<C>): mut<int32> { return c.n; }
function change(u: mut<D | B>): int32 {
    if (!is<D>(u)) return 0;
    let p: mut<int32> = pick(u.v);
    p = 1;
    const s = u.a;
    p = s + 1;
    return p * 10 + s;
}
export function run(): int32 {
    let u: D | B = { a: 3, v: { n: 0 } };
    return change(u);
}
