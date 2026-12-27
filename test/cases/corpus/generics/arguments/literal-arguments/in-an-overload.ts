class Log { n: int32; constructor() { this.n = 0; } }
function step(log: mut<Log>, n: int32): int32 { log.n = log.n * 10 + n; return n; }
function put(xs: string[], b: int32): int32 { return 1; }
function put(xs: int32[], b: int32): int32 { return 2; }
export function run(): int32 { let log = new Log(); const last = put([step(log, 2), step(log, 3)], step(log, 4)); return log.n * 10 + last; }