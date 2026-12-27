function stop(): never { throw new Error("stop"); }
function take(x: mut<int32 | null>): int32 { x = 0; return 1; }
export function run(): int32 { try { return take(true ? stop() : stop()); } catch (e) { return 9; } }