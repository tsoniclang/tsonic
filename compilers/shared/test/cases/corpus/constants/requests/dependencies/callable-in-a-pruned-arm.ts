class Log { n: int32; constructor() { this.n = 0; } }
function add(log: mut<Log>, n: int32): void { log.n += n; }
class Box<N extends comptime<int32>> {
    log: mut<Log>;
    constructor(log: mut<Log>) { this.log = log; }
    @drop end(this: mut<Box<N>>): void { if (comptime(N === 0)) { const write = add; write(this.log, 7); } else add(this.log, N); }
}
export function run(): int32 {
    let log = new Log();
    { const u: Box<4> | null = new Box<4>(log); }
    { const v: Box<0> | null = new Box<0>(log); }
    return log.n;
}