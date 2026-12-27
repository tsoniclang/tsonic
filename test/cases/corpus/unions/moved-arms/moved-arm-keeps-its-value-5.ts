class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
class Plain { n: int32; constructor(n: int32) { this.n = n; } }
class Other { n: int32; constructor(n: int32) { this.n = n; } }
type Few = Mark | Plain;
type Many = Mark | Plain | Other;
function make(log: mut<Log>, first: boolean): Few { return first ? new Mark(log, 3) : new Plain(4); }
function value(x: Many): int32 { if (is<Mark>(x)) return x.n; if (is<Plain>(x)) return x.n * 10; return -1; }
class Box { content: Many; constructor(content: owned<Many>) { this.content = move(content); } }
function work(log: mut<Log>, first: boolean): int32 { const few = make(log, first); if (is<Mark>(few)) { const box = new Box(move(few)); return value(box.content); } const box = new Box(move(few)); return value(box.content); }
export function f(first: boolean): int32 { let log = new Log(); const v = work(log, first); return v * 1000 + log.n; }