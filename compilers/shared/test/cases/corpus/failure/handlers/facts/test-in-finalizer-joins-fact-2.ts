function note(): void {}
function f(w: int32 | null): int32 { let v = w; try { note(); v = 3; } finally { if (v !== null) { throw new Error("one"); } } }
export function main(): void {}