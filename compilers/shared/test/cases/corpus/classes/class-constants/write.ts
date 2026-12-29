class A { static readonly a: int32 = 1; }
export function run(): int32 { A.a = 3; return 1; }