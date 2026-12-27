class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class Tx {
    log: Shared<Log>;
    constructor(log: Shared<Log>) { this.log = copy(log); }
    @finish commit(this: owned<Tx>): void { this.log.value.add(1); }
    @finish rollback(this: owned<Tx>): void { this.log.value.add(2); }
}
class Group {
    tx: Tx;
    fail: boolean;
    constructor(log: Shared<Log>, fail: boolean) { this.tx = new Tx(log); this.fail = fail; }
    @finish close(this: owned<Group>): void {
        if (this.fail) { move(this.tx).rollback(); throw new Error("abort"); }
        move(this.tx).commit();
    }
}
export function run(fail: boolean): int32 {
    const log = new Shared<Log>(new Log());
    try { const g = new Group(log, fail); move(g).close(); }
    catch (e) { if (e.message !== "abort") return 0; log.value.add(3); }
    return log.value.n.load();
}