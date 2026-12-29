class A { static readonly a: int32 = B.b + 1; }
class B { static readonly b: int32 = c; }
const c: int32 = 5;
const d: int32 = A.a;
export function run(): int32 { return d; }