function first<T extends ImplicitlyCopyable>(a: Slice<T>): T { return a[0]; }
function last<T>(a: owned<T[]>): T { return a.remove(a.count - 1); }
export function run(): int32 { const a = [1, 2]; const b: string[] = ["x"]; return first([...a, 3]) + last([0, ...a]) + (first([...b]) === "x" ? 10 : 0); }