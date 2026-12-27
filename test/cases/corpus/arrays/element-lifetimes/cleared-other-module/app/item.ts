export class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
export class Item {
    log: Shared<Log>; n: int32;
    constructor(log: Shared<Log>, n: int32) { this.log = copy(log); this.n = n; }
    @drop end(this: mut<Item>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.n); }
}
export function make(log: Shared<Log>): Item[] { return [new Item(log, 5), new Item(log, 6)]; }