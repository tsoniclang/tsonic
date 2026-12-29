function stop(): never { throw new Error("stop"); }
function next(count: mut<int32>): int32 { count += 1; return count; }
function two(a: int32, b: int32): int32 { return a * 10 + b; }
function part(kind: int32, count: mut<int32>): int32 {
    if (kind === 0) return two(next(count), stop());
    if (kind === 1) return next(count) + (kind === 1 ? two(next(count), stop()) : 2);
    return two(next(count), kind === 2 ? stop() : next(count));
}
export function run(kind: int32): int32 {
    let count: int32 = 0;
    try { return part(kind, count); } catch { return -count; }
}