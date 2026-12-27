class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + 1; } }
function work(log: mut<Log>, q: boolean): void { const a = new Mark(log); if (q) throw new Error("x"); }
export function f(q: boolean): int32 { let log = new Log(); try { work(log, q); log.n = log.n * 10 + 2; } catch { log.n = log.n * 10 + 3; } finally { log.n = log.n * 10 + 4; } return log.n; }