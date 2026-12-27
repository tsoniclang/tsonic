class A { static readonly size: int32 = 1; }
class B { static readonly size: int32 = 2; }
const size: int32 = 3;
export function run(): int32 { return A.size * 100 + B.size * 10 + size; }