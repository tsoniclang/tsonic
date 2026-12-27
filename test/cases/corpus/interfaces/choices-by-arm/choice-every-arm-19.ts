function t(s: owned<((x: int32) => int32) | ((x: boolean) => int32)>): int32 { return 1; }
function t(s: int32): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? (x: int32): int32 => x : (x: boolean): int32 => 1); }