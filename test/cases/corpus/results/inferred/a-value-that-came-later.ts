function size(): uint32 { return 3; }
function f(b: boolean, x: int32) { try { if (b) return x << comptime(size()); return "a"; } finally { return 5; } }
export function run(): int32 { return f(true, 1) + f(false, 1); }