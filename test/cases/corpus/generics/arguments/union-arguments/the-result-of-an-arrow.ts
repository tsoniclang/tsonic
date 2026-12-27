function map<T, U>(a: T, change: (a: T) => U | null): origins<U[], a> { return []; }
export function run(a: int32): uint32 { const x: string[] = map(a, n => n > 1 ? `${n}` : null); return x.count; }