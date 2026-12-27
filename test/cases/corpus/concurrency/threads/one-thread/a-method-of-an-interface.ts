interface Server { later(f: owned<() => int32>): Task<int32>; }
export function run(server: Server, n: int32): Task<int32> { return server.later((): int32 => n); }