class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log, log>; n: int32; constructor(log: mut<Log>, n: int32) { this.log = log; this.n = n; } @drop end(this: mut<Mark>): void { this.log.n = this.log.n * 10 + this.n; } }
function f(...m: Slice<Mark>): int32 { return m[0].n; }
export function run(): int32 { let a = new Log(); let b = new Log(); const n = f(new Mark(a, 1), new Mark(b, 2)); return n * 100 + a.n * 10 + b.n; }