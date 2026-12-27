export function run(items: mut<Task<void>[]>, x: int32 | null): int32 {
    let y: int32 | null = x;
    if (y === null) return 0;
    try { items.clear(); } catch (e) { y = null; }
    return y;
}