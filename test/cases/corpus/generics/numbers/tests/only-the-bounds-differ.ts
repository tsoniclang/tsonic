function f<T extends int32 | float64>(x: T): void {}
function f<T extends int32 | int8>(x: T): void {}
export function run(): int32 { return 1; }