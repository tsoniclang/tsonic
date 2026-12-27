function on(call: (a: int32, s: mut<int32[]>) => int32): int32 { let l: int32[] = []; return call(1, l); }
export function run(): int32 { return on(x => x); }