class C { n: int32; constructor(n: int32) { this.n = n; } }
type P = { x: C, y: C };
type A = { a: P, p: C };
type B = { z: string };
function add(c: mut<C>, n: int32): void { c.n += n; }
function whole(u: A | B): int32 { return is<A>(u) ? u.a.x.n + u.a.y.n : 0; }
function f(u: mut<A | B>): int32 {
    if (!is<A>(u)) return 0;
    const s: borrow<C> = u.a.x;
    add(u.a.y, u.p.n);
    const w = whole(u);
    return s.n + w;
}
export function run(): int32 {
    let u: A | B = { a: { x: new C(1), y: new C(2) }, p: new C(5) };
    return f(u) + 8;
}
