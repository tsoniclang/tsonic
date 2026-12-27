function pick<T>(value: T | null, step: ((x: T) => int32) | null): int32 { return value === null || step === null ? 0 : step(value); }
export function f(): int32 { return pick(int32(5), x => x * 2); }
export function main(): void {}