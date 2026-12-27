interface Into<T> { into(one: T): int32; }
class A implements Into<int32>, Into<string> { constructor() {} into(one: int32): int32 { return 1; } into(one: string): int32 { return 2; } }
function put<T>(to: Into<T>, x: T): int32 { return to.into(x); }
export function run(): int32 { return put(new A(), "a"); }