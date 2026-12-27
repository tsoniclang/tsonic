function h(n: int32): int32 { return n; }
export function run(x: int32): int32 {
    const k: (n: int32) => int32 = h;
    const j = h;
    return k(j(x));
}