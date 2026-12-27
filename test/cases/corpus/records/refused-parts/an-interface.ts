interface Named { name(): string; }
export function run(p: Named): int32 { const { name } = p; return 1; }