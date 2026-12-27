function size(): uint32 { return 32; }
function f(x: int32): int32 { return x << comptime(size()); }
export const i = f(1);
export const j = f(2);