function opt<T>(v: owned<T>): T | null { return move(v); }
export function f(): int32 { return opt(int32(3)) ?? 0; }