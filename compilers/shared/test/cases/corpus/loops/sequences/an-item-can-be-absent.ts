function* some(): Sequence<int32 | null> { yield 1; yield null; yield 2; }
export function run(): uint32 { let count: uint32 = 0; for (const item of some()) count = count + 1; return count; }