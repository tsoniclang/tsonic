function f(): int32 { for (let i = 0; i < 3; i += 1) { try { continue; } finally { break; } } return 1; }
export function main(): void {}