function id<T>(x: owned<T>): T { return move(x); }
export function run(): int32 { const f = id((x: int32) => x > 1); return f(2) ? 1 : 2; }