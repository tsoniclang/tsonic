function count<T extends ImplicitlyCopyable>(xs: T[], x: T): uint32 { return xs.len(); }
export function run(): uint32 { return count([], "a"); }