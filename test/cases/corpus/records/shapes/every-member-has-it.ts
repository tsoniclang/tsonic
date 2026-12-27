type U = { n: int32, a: int32 } | { n: int32 };
export function run(x: U): boolean { return has<{ n: int32 }>(x); }