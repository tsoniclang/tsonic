class Cell {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(3); }
}
function observe<T extends Sendable & Shareable>(x: T): void {}
export function run(): int32 {
    const m = new Mutex<int32>(2);
    const c = new Cell();
    observe(m);
    observe(c);
    using g = m.lock();
    g.value += c.n.load();
    c.n.store(g.value);
    return c.n.load();
}