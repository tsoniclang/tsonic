class Log { n: int32; constructor() { this.n = 0; } }
class Part { n: int32; constructor(log: mut<Log>, n: int32) { log.n = log.n * 10 + n; this.n = n; } }
function f(a: int32, ...p: Slice<Part>): int32 { return a * 100 + p[0].n * 10 + p[1].n; }
export function run(): int32 { let log = new Log(); const n = f(3, new Part(log, 1), new Part(log, 2)); return n * 100 + log.n; }