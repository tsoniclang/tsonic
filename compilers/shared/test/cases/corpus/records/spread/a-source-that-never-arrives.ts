function fail(): never { throw new Error("no"); }
export function run(): int32 { try { const r = { x: 1, ...fail(), y: 2 }; return r.x; } catch { return 7; } }