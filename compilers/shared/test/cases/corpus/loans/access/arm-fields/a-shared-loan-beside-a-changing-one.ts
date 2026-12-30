class C { n: int32; constructor(n: int32) { this.n = n; } }
type A = { x: C, y: C, p: C };
type B = { z: string };
function add(c: mut<C>, n: int32): void { c.n += n; }
function f(u: mut<A | B>): int32 {
    if (!is<A>(u)) return 0;
    const s: borrow<C> = u.x;
    add(u.y, u.p.n);
    return s.n;
}
export function run(): int32 { let u: A | B = { x: new C(1), y: new C(2), p: new C(3) }; return f(u); }
