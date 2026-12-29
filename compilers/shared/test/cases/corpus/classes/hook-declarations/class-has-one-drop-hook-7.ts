class Log { n: int32; constructor() { this.n = 0; } }
class Tx { log: mut<Log, log>; n: int32; constructor(log: mut<Log>) { this.log = log; this.n = 5; } @finish keep(this: owned<Tx>): void { this.log.n = 1; } @finish undo(this: owned<Tx>): void { this.log.n = 2; } }
function work(log: mut<Log>, keep: boolean): void { const t = new Tx(log); if (keep) move(t).keep(); else move(t).undo(); }
export function f(keep: boolean): int32 { let log = new Log(); work(log, keep); return log.n; }