function abort(x: mut<int32 | null>): never { throw new Error("a"); }
function choose(x: mut<int32 | null>): int32 { x ?? abort(x ?? abort(x)); return 1; }
export function run(): int32 { let x: int32 | null = 1; return choose(x); }