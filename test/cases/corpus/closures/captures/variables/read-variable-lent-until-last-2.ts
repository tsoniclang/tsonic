function see(n: int32): void {}
function f(): void { let n = 1; const k = (): int32 => n; see(k()); n = 2; }
export function main(): void {}