interface P { add<T extends int32 | float64>(x: T): T; }
class A implements P { constructor() {} add<T extends float64 | int32>(x: T): T { return x + x; } }
export function run(): float64[] { const a = new A(); return [a.add(1.5), float64(a.add(int32(2)))]; }