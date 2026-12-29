function one<T extends Copy>(step: (x: T) => int32, value: T): int32 { return step(value); }
export function f(): int32 { return one((x, y) => 1, true); }
export function main(): void {}