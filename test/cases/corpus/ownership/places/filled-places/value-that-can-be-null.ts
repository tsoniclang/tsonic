function f(): int32 | null { return null; }
export function run(): int32 { let x: int32 | null = null; x ??= f(); return x; }