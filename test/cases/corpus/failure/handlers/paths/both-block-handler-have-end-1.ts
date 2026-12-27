function f(): int32 { try { throw new Error("a"); } catch (e) { return 1; } }
export function main(): void {}