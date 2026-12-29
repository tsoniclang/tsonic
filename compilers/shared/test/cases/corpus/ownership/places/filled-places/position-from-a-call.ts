function next(): uint32 { return 0; }
export function run(): int32 { let a: (int32 | null)[] = [null, 5]; a[next()] ??= 7; return a[next()]; }