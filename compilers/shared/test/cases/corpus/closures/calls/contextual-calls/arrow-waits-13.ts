function run<T>(value: T, step: ((x: T) => int32) | ((x: T, y: T) => int32)): int32 { return 0; }
export function f(): int32 { return run(int32(5), (x, y) => x * y); }