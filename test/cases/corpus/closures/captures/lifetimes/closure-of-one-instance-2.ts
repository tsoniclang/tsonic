class Log { n: int32; constructor() { this.n = 0; } }
class R { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop end(this: mut<R>): void { this.log.n += 1; } }
function hold<T>(t: owned<T>): int32 { let held = move(t); const k = move((): int32 => { const s: borrow<T> = held; return 1; }); return k(); }
export function f(n: int32): int32 { let log = new Log(); const sum = hold(n) + hold(new R(log)); return log.n * 10 + sum; }