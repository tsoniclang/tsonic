class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
    add(n: int32): void { this.n.store(this.n.load() * 10 + n); }
}
class C { n: int32; constructor(n: int32) { this.n = n; } }
class R {
    c: borrow<C, c>;
    log: Shared<Log>;
    constructor(c: C, log: Shared<Log>) { this.c = c; this.log = copy(log); }
    @drop end(this: mut<R>): void { this.log.value.add(this.c.n); }
}
class V { c: mut<C, c>; constructor(c: mut<C>) { this.c = c; } }
export function run(): int32 {
    const log = new Shared<Log>(new Log());
    let c = new C(7);
    {
        const p = new V(c);
        const r = new R(p.c, log);
        const later: borrow<C> = p.c;
        log.value.add(later.n);
    }
    c.n = 2;
    return log.value.n.load() + c.n;
}