function async(n: int32): int32 { return n; }
function of(): int32 { return 4; }
export function run(flag: boolean): int32 { const a = flag ? async(1) : async(2); const b = async (3); return a + b + async(async(of())); }