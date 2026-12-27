function same<T>(a: T | null, b: T | null): boolean { return true; }
export function run(a: int32 | null, b: string | null): boolean { return same(a, b); }