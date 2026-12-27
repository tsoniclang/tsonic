function pair(a: int32, b: mut<int32 | null>): void {}
export function f(flag: boolean, h: mut<int32 | null>, other: int32): void { if (h === null) pair((flag ? h : other) ?? 0, h); }