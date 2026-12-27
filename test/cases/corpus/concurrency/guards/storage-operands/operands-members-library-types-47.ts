function f(s: Shared<int32 | null>): int32 { if (s.value !== null) { return s.value; } return 1; }
export function main(): void {}