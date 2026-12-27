function* rows(): Sequence<int32> { try { yield 2; } finally { throw new Error("closed"); } }
export function run(): int32 { try { for (const v of rows()) break; } catch { return 1; } return 0; }