class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } note(this: mut<Mark>): void { this.log.n = this.log.n * 10 + 9; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function work(log: mut<Log>): void { let a = new Mark(log, 1); a.note(); }
export function f(): int32 { let log = new Log(); work(log); return log.n; }