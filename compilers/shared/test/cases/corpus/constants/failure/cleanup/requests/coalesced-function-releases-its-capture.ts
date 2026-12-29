class Log { n: int32; constructor() { this.n = 0; } }
class Mark { log: mut<Log>; constructor(log: mut<Log>) { this.log = log; } @drop end(this: mut<Mark>): void { this.log.n += 1; } }
function see(mark: Mark): void {}
function call(run: () => void): int32 { run(); return 2; }
function noop(): void {}
function count(): int32 {
    let log = new Log();
    { const m = new Mark(log); call([(null ?? move((): void => { see(m); })) ?? noop][0]); }
    return log.n;
}
export function run(): int32 { return comptime(count()) * 10 + count(); }