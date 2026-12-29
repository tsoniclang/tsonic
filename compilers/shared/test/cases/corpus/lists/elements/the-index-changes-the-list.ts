function next(a: mut<int32[]>): uint32 { a.clear(); return 0; }
export function run(a: mut<int32[]>): int32 { return a[next(a)]; }