import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, n: int32): void { log.value.n.store(log.value.n.load() + n); }
class D { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<D>): void { add(this.log, 1); } }
class Tx { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @finish close(this: owned<Tx>): void { add(this.log, 100); } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function f<T extends Clone>(x: owned<Box<T> | Tx | null>, fail: boolean): void {
    if (!is<Tx>(x)) { if (fail) throw new Error("x"); return; }
    move(x).close();
}
export function run(fail: boolean): int32 {
    const log = new Arc<Log>(new Log());
    try { f<Arc<D>>(new Box<Arc<D>>(new Arc<D>(new D(log))), fail); } catch (e) { add(log, 10); }
    return log.value.n.load();
}