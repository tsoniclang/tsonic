function pair(a: int32, b: mut<int32 | null>): borrow<int32, a> { return a; }
function set(b: mut<int32 | null>): void { b = 1; }
export function f(flag: boolean, input: int32 | null, other: int32): void { let x = input; if (x === null) { set(x); pair((flag ? x : other) ?? 0, x); } }