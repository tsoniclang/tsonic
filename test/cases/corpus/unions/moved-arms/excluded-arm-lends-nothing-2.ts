class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function maybe(log: mut<Log>, some: boolean): Mark | null { return some ? new Mark(log, 3) : null; }
function work(log: mut<Log>, some: boolean): int32 { const got: Mark = maybe(log, some) ?? maybe(log, !some) ?? new Mark(log, 6); return got.n; }
export function f(some: boolean): int32 { let log = new Log(); const v = work(log, some); return v * 1000 + log.n; }