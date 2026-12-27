async function pause(): Task<int32> { return 1; }
class Server { async later(this: Server, f: owned<() => int32>): Task<int32> { const n = await pause(); return f() + n; } }
export function run(server: Server, n: int32): Task<int32> { return server.later((): int32 => n); }