function pair(a: int32, b: mut<int32 | null>): void {}
export function f(flag: boolean, input: int32 | null, other: int32): void { let x = input; if (x === null) pair((flag ? x : other) ?? 0, x); }