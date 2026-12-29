function sink<T extends Plain>(value: T): int32 { return 1; }
function discard<T extends Plain>(item: owned<T>, use: (value:T) => T): int32 { return sink<T>(use(item)); }
export function run(): int32 { return discard<int32>(7, (value: int32): int32 => value + 2); }