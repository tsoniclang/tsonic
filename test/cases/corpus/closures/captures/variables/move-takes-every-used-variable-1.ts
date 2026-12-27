function see(n: int32): void {}
function f(): void { let n = 1; const k = move((): int32 => n); see(n); }
export function main(): void {}