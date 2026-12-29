function whole(a: int32 | null, b: mut<int32 | null>): void {}
export function f(flag: boolean, input: int32 | null, other: int32): void { let x = input; if (x === null) whole(flag ? x : other, x); }