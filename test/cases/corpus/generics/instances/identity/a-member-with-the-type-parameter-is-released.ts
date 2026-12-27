class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, n: int32): void { log.value.n.store(log.value.n.load() + n); }
class D { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<D>): void { add(this.log, 1); } }
class Tx { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @finish close(this: owned<Tx>): void { add(this.log, 100); } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function f<T extends Copyable>(x: owned<Box<T> | Tx | null>, fail: boolean): void {
    if (!is<Tx>(x)) { if (fail) throw new Error("x"); return; }
    move(x).close();
}
export function run(fail: boolean): int32 {
    const log = new Shared<Log>(new Log());
    try { f<Shared<D>>(new Box<Shared<D>>(new Shared<D>(new D(log))), fail); } catch (e) { add(log, 10); }
    return log.value.n.load();
}