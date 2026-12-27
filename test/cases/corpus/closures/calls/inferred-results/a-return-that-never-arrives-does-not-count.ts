function fail(): never { throw new Error("a"); }
export function run(): int32 { const f = (b: boolean) => { if (b) return fail(); return 1; }; const n: int32 = f(false); return n; }