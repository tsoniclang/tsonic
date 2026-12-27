class P implements ImplicitlyCopyable { x: int32; y: int32; constructor(x: int32) { this.x = x; this.y = 0; } }
class Box { p: P; constructor(x: int32) { this.p = new P(x); }
    add(this: mut<Box>, p: P): void { this.p.x += p.x; this.p.y += p.x; } }
function see(p: P): int32 { return p.x; }
function two(a: P, b: P): int32 { return a.x * 100 + b.x; }
function change(b: mut<P>): int32 { b.x += 1; return b.x; }
function after(a: P, b: int32): int32 { return a.x * 100 + b; }
function both(a: P, b: mut<P>): int32 { b.x = 50; return a.x; }
function fresh(b: mut<P>): P { b = new P(b.x + 1); return b; }
function apply(f: (p: P, q: mut<P>) => int32, p: mut<P>): int32 { return f(p, p); }
async function wait(): Task<int32> { return 1; }

        async function long(p: P, n: int32): Task<int32> { const a = await wait(); return p.x * 10 + n + a; }
        export async function waits(): Task<int32> { let p = new P(3); const t = long(p, p.x); p.x = 9; return await move(t) * 10 + p.x; }
        export function arrow(): int32 { let p = new P(3); const f = move(() => see(p)); p.x = 9; return f() * 10 + p.x; }
        export function behind(): int32 { const p = new P(4); const f = keep(p); return f(); }
        function keep(p: P): () => int32 { return move(() => p.x + p.y); }