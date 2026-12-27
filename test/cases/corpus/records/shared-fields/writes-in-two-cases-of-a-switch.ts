type A = { v: int32 | null, a: int32 }; type B = { v: int32 | null, b: string }; type C = { v: int32 | null, c: string };
export function run(x: mut<A | B | C>): int32 {
    if (x.v === null) return 0;
    switch (x) { case is<A>: x.v = null; case is<B>: x.v = 1; default: x.v = null; }
    return x.v;
}