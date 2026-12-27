function f(s: Shared<() => int32>): int32 { return s.value(); }
export function main(): void {}