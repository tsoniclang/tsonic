function read(k: () => int32): int32 { return k(); }
function f(): void { let n = 1; const k = (): int32 => n; n = 2; read(k); }
export function main(): void {}