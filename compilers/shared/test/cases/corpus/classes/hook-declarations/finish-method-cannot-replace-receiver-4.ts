class Log { n: int32; constructor() { this.n = 0; } }
class Tx { log: mut<Log, log>; n: int32; constructor(log: mut<Log>) { this.log = log; this.n = 5; } @finish end(this: owned<Tx>): void { reset(this); this.log.n = this.n; } }
function reset(t: mut<Tx>): void { t.n = t.n + 1; }
function work(log: mut<Log>): void { const t = new Tx(log); move(t).end(); }
export function f(): int32 { let log = new Log(); work(log); return log.n; }