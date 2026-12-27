class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function see(m: Mark): int32 { return m.n; }
function work(log: mut<Log>, a: int32): int32 { let v = 0; for (let i = 0; i < a; i += 1) { const m = new Mark(log, i + 1); const k = move((): int32 => see(m)); v += k(); } return v; }
export function f(a: int32): int32 { let log = new Log(); const v = work(log, a); return v * 1000 + log.n; }