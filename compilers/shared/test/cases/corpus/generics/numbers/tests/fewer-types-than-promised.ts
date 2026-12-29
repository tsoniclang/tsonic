interface Adder { add<T extends int32 | float64>(x: T, y: T): T; }
class P implements Adder { add<T extends int32 | int8>(x: T, y: T): T { return x + y; } }
export function run(): float64 { return 1; }