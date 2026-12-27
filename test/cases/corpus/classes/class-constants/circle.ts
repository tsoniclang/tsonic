class A { static readonly first: int32 = B.second; }
class B { static readonly second: int32 = A.first; }
export function run(): int32 { return 1; }