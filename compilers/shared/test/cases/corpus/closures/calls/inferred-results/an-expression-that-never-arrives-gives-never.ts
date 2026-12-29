function fail(): never { throw new Error("a"); }
export function run(): int32 { const f = (): int32 => { const g = () => fail(); return g(); }; try { return f(); } catch { return 6; } }