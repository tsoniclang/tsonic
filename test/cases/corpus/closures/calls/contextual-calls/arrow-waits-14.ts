function run<T>(value: T, step: ((x: T) => int32) | null): int32 { return 0; }
export function f(): int32 { return run(true, (x: int32): int32 => x); }
export function main(): void {}