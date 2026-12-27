function fail(): int32 { throw new Error("from the function"); }
export function run(): int32 { const k: () => int32 = fail; return k(); }