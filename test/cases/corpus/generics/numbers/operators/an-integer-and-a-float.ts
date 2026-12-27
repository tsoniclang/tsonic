function f<T extends int32 | float64>(x: T, y: T): T { return checked(x + y); }
export function run(): int32 { return 1; }