function f(): int32 { try { throw new Error("a"); } catch { return 1; } finally { } }
export function main(): void {}