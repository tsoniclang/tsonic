class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function take(a: owned<Mark>, n: int32): int32 { return a.n + n; }
function work(log: mut<Log>, n: int32): int32 { const a = new Mark(log, 1); const v = take(move(a), 1); return v * n; }
export function f(n: int32): int32 { let log = new Log(); const v = work(log, n); return v * 100 + log.n; }