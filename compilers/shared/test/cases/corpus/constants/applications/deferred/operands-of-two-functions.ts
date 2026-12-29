function size(): uint32 { return 32; }
function f(x: int32): int32 { return x << comptime(size()); }
export function a(): int32 { return comptime(f(1)); }
export function b(): int32 { return comptime(f(2)); }