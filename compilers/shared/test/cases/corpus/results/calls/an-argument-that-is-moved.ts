function f(x: owned<string[]>, y: int32) { return y; }
export function run(): int32 { const a: string[] = ["a"]; return f(move(a), 2); }