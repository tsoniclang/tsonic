class Log {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); }
}
class Ticket {
    log: Shared<Log>;
    constructor(log: Shared<Log>) { this.log = copy(log); }
    read(): int32 { return this.log.value.n.load() + 2; }
    @drop end(this: mut<Ticket>): void { this.log.value.n.store(this.log.value.n.load() + 1); }
}
function swap(g: owned<() => int32>, log: Shared<Log>): int32 {
    const before = g();
    g = () => 7;
    return 100 * before + 10 * log.value.n.load() + g();
}
export function run(): int32 {
    const log = new Shared<Log>(new Log());
    const t = new Ticket(log);
    return swap(move(() => t.read()), log);
}