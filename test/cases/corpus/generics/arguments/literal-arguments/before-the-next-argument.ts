class Log { n: int32; constructor() { this.n = 0; } }
function step(log: mut<Log>, n: int32): int32 { log.n = log.n * 10 + n; return n; }
function put<T extends ImplicitlyCopyable>(a: T, xs: T[], b: T): origins<T, b> { return b; }
export function run(): int32 { let log = new Log(); const last = put(step(log, 1), [step(log, 2), 7, step(log, 3)], step(log, 4)); return log.n * 10 + last; }