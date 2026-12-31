function size(): uint32 { return 3; }
function f(b: boolean, x: int32) { try { try { if (b) return x << comptime(size()); return 5; } finally { throw new Error("x"); } } catch { return 5; } }
export function run(): int32 { return f(true, 1) + f(false, 1); }