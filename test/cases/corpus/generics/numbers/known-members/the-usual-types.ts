function size<T extends int32 | float64>(x: T): string { return is<int32>(x) ? "int32" : "float64"; }
function g<T extends int32 | float64>(x: T | string): string { return is<string>(x) ? "string" : size<T>(x); }
export function run(): string { return size(1) + size(0.5) + size(-1) + g(1) + g(0.5); }