interface Add<T extends int32 | float64> { add(x: T, y: T): T; }
class A<T extends float64 | int32> implements Add<T> { constructor() {} add(x: T, y: T): T { return x + y; } }
function use<T extends int32 | float64, B extends Add<T>>(b: B, x: T): T { return b.add(x, x); }
export function run(): float64 { return use<float64, A<float64>>(new A<float64>(), 1.5); }