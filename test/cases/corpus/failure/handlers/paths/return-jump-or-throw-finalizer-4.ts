function f(): int32 { try { throw new Error("a"); } finally { return 1; } }
export function main(): void {}