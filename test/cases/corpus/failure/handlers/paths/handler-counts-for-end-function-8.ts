function one(): int32 { return 1; }
function f(): int32 { try { true || one() === 1; return 1; } catch { } }
export function main(): void {}