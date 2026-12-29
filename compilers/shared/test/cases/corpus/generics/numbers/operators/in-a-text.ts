function f<T extends int32 | float64>(x: T): string { return `${x}`; }
export function run(): string { return f(1.5); }