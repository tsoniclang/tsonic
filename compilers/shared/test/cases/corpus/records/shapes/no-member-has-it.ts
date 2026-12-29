type U = { n: int32 } | { n: int64 };
export function run(x: U): boolean { return has<{ m: int32 }>(x); }