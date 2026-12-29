function f<T extends int32 | float64>(x: T, y: T): boolean { return x < y || x === y; }
export function run(): boolean[] { return [f(int32(1), 2), f(2.0, 1.0), f(1.5, 1.5)]; }