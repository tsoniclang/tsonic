function stop(): int32 { throw new Error("no"); }
export function run(): int32 { let x: int32 | null = null; try { x ??= stop(); } catch { return x === null ? 1 : 2; } return 3; }