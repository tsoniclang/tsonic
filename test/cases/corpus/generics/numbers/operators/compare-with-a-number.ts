function f<T extends int32 | float64>(x: T): boolean { return x > 0 && 0 !== x; }
export function run(): boolean[] { return [f(int32(1)), f(-2.0)]; }