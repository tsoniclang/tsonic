class Log {
    value: int32;
    constructor() { this.value = 0; }
}
class Stamp {
    log: mut<Log>;
    constructor(log: mut<Log>) { this.log = log; }
    @drop record(this: mut<Stamp>): void { this.log.value += 1; }
}
class Envelope {
    stamp: Stamp;
    constructor(log: mut<Log>) { this.stamp = new Stamp(log); }
}
function work(log: mut<Log>, early: boolean): void {
    const first = new Envelope(log);
    if (early) return;
}
export function run(early: boolean): int32 {
    let log = new Log();
    work(log, early);
    return log.value;
}