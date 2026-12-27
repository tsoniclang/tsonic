class Ticket { @finish end(this: owned<Ticket>): void {} }
class Counter {
    log: Shared<Atomic<int32>>;
    constructor(log: Shared<Atomic<int32>>) { this.log = copy(log); }
    @drop end(this: mut<Counter>): void { this.log.value.store(1); }
}
function countOnce(log: Shared<Atomic<int32>>): void { const count = new Counter(log); }
export function run(): int32 {
    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const ticket = new Ticket();
    countOnce(log);
    move(ticket).end();
    return log.value.load();
}