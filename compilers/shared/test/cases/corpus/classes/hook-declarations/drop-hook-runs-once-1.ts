class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function work(one: mut<Log>, two: mut<Log>): void { const a = new Mark(one, 1); const b = new Mark(two, 2); }
export function f(): int32 { let one = new Log(); let two = new Log(); work(one, two); return one.n * 100 + two.n; }