function f<T>(a: T | int64): boolean { return true; }
export function run(): boolean { return f(1); }