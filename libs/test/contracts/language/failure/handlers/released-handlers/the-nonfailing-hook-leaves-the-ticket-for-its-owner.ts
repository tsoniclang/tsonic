import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Ticket { @finish end(this: owned<Ticket>): void {} }
class Counter {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @drop end(this: mut<Counter>): void { this.log.value.store(1); }
}
function countOnce(log: Arc<Atomic<int32>>): void { const count = new Counter(log); }
export function run(): int32 {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const ticket = new Ticket();
    countOnce(log);
    move(ticket).end();
    return log.value.load();
}