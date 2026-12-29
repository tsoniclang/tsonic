type N = int32 | float64;
function f<T extends N>(x: T): T { return x; }
export function run(): int32 { f<N>(1); return 1; }