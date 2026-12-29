function t(s: float64 | null): int32 { return 1; }
function t(s: string): int32 { return 2; }
export function f(b: boolean): int32 { return t(b ? 1 : 2.5); }