function f(a: Slice<int32>): int32 { return 1; }
function f(a: Slice<string>): int32 { return 2; }
export function run(): int32 { const a = [1]; const b = ["a"]; return f([...a]) * 10 + f([...b, "c"]); }