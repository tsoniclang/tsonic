type A = { a: int32, v: int32 | null };
type B = { b: int32, v: int32 | null };
function reset(x: mut<A | B>): void { x = { a: 0, v: null }; }
export function f(x: mut<A | B>): int32 {
    if (is<A>(x)) {}
    if (x.v === null) return 0;
    reset(x);
    return x.v;
}