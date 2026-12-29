export function f(): int32 { let flag = true; const known = flag || true; return comptime(known) ? 1 : 0; }
export function main(): void {}