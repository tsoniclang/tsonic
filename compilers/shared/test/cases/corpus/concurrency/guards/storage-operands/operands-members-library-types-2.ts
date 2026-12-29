function see(n: int32): int32 { return n; }
function f(): int32 { return await see(true); }
export function main(): void {}