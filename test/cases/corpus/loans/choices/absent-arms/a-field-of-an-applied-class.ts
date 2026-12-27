class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log>; n: int32; constructor(log: mut<Log>) { this.log = log; this.n = 1; } }
class Box<T> { m: T | never; constructor(v: owned<T>) { this.m = move(v); } }
function make(log: mut<Log>): Box<Mark> { return new Box<Mark>(new Mark(log)); }
export function run(): int32 { let log = new Log(); const m = make(log); return m.m.log.n; }