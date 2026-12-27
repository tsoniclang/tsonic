class Log {
    value: int32;
    constructor() { this.value = 0; }
}
class Stamp {
    log: mut<Log>;
    constructor(log: mut<Log>) { this.log = log; }
    @drop record(this: mut<Stamp>): void { this.log.value += 1; }
}
function test(value: Stamp, flag: boolean): boolean { return flag; }
export function run(flag: boolean): int32 {
    let log = new Log();
    if (test(new Stamp(log), flag)) return log.value;
    {
        let stamp = new Stamp(log);
        stamp;
        flag ? stamp : stamp;
    }
    return 10 + log.value;
}