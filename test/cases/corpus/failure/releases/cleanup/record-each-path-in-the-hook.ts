class Trace {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
}
class Q {
    n: int32;
    log: Shared<Trace>;
    constructor(n: int32, log: Shared<Trace>) { this.n = n; this.log = copy(log); }
    @drop end(this: mut<Q>): void {
        try { this.log.value.n.store(6 / this.n); }
        catch (e) { this.log.value.n.store(8); }
        finally { this.log.value.n.store(this.log.value.n.load() + 1); }
    }
}
export function run(n: int32): int32 {
    const log = new Shared<Trace>(new Trace());
    { const q = new Q(n, log); }
    return log.value.n.load();
}