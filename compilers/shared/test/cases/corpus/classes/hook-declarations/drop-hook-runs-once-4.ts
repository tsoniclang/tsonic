class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
class Two { a: Mark; n: int32; constructor(log: mut<Log>) { this.a = new Mark(log, 1); this.n = 7; } }
function work(log: mut<Log>): int32 { const two = new Two(log); return two.n; }
export function f(): int32 { let log = new Log(); const v = work(log); return v * 100 + log.n; }