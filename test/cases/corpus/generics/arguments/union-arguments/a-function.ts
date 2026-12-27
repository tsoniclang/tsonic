function none<T>(a: T | null): T[] { return []; }
export function run(): uint32 { const f: (a: int32) => int32 = a => a + 1; const x: ((a: int32) => int32)[] = none(f); return x.count; }