import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class Tx {
    log: Arc<Log>;
    constructor(log: Arc<Log>) { this.log = log.clone(); }
    @finish commit(this: owned<Tx>): void { this.log.value.fetchAdd(1); }
    @finish rollback(this: owned<Tx>): void { this.log.value.fetchAdd(2); }
}
class Group {
    tx: Tx;
    fail: boolean;
    constructor(log: Arc<Log>, fail: boolean) { this.tx = new Tx(log); this.fail = fail; }
    @finish close(this: owned<Group>): void {
        if (this.fail) { move(this.tx).rollback(); throw new Error("abort"); }
        move(this.tx).commit();
    }
}
export function run(fail: boolean): int32 {
    const log = new Arc<Log>(new Log());
    try { const g = new Group(log, fail); move(g).close(); }
    catch (e) { if (e.message !== "abort") return 0; log.value.fetchAdd(3); }
    return log.value.n.load();
}