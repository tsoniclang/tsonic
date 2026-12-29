import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class Cell { n: int32; constructor(n: int32) { this.n = n; } }
class End {
    c: borrow<Cell, c>;
    log: Arc<Log>;
    constructor(c: Cell, log: Arc<Log>) { this.c = c; this.log = log.clone(); }
    @drop end(this: mut<End>): void { this.log.value.fetchAdd(this.c.n); }
}
function read(early: boolean, log: Arc<Log>): int32 {
    const c = new Cell(5);
    const end = new End(c, log);
    const v: borrow<Cell> = c;
    if (early) return 0;
    return v.n;
}
export function run(early: boolean): int32 {
    const log = new Arc<Log>(new Log());
    const result = read(early, log);
    return 10 * result + log.value.n.load();
}