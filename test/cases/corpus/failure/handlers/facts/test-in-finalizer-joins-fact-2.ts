function note(): void {}
function f(w: int32 | null): int32 { let v = w; try { note(); v = 3; } finally { if (v !== null) { return 1; } } }
export function main(): void {}