class Log { n: int32; constructor() { this.n = 0; } }
function left(log: mut<Log>): null { log.n += 1; return null; }
function count(): int32 { let log = new Log(); const n = left(log) ?? 2; return log.n * 10 + n; }
export function run(): int32 { return comptime(count()) * 100 + count(); }