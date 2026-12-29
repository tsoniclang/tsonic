function f(): int32 | null { return 1; }
export function run(): int32 { switch (f()) { case null: return 1; default: return 2; } }