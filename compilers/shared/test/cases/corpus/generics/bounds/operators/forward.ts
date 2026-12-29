function sum<T extends Add>(x: T, y: T): T { return x + y; }
function forward<N extends int16 | int32>(x: N, y: N): N { return sum<N>(x, y); }
export function run(): int32 { return forward<int32>(3, 4); }
