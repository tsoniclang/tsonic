function two<T, U>(a: T | U): boolean { return true; }
export function run(a: int32 | string): boolean { return two(a); }