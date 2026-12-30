function next(n: int32): int32 {
    if (n < 0) { throw new Error("no"); }
    return n + 1;
}
function kept(change: (n: int32) => int32): () => int32 {
    return () => change(6) * 2;
}
export function run(): int32 { return kept(next)(); }
