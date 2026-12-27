export function f(): int32 | null { return comptime(g()); }
function g(): int32 | null { return null; }