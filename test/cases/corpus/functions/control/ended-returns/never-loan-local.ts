function abort(x: mut<int32 | null>): never { throw new Error("a"); }
export function run(): int32 { let x: int32 | null = 1; const y = x ?? abort(x ?? abort(x)); return y; }