class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function see(m: Mark): int32 { return m.n; }
function work(log: mut<Log>, a: int32): int32 { const m = new Mark(log, a); const outer = move((): int32 => { const inner = (): int32 => see(m); return inner() * 2; }); return outer(); }
export function f(a: int32): int32 { let log = new Log(); const v = work(log, a); return v * 1000 + log.n; }