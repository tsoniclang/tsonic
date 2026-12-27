function run<T>(value: T, step: ((x: T) => int32) | null): int32 { return step === null ? 0 : step(value); }
export function f(): int32 { return run(int32(5), x => x * 2); }