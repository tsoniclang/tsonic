import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: int32; constructor() { this.n = 0; } }
class Item { log: Arc<Atomic<int32>>; constructor(log: owned<Arc<Atomic<int32>>>) { this.log = move(log); } @drop end(this: mut<Item>): void { this.log.value.store(this.log.value.load() + 1); } }
function fail(): Item { throw new Error("no"); }
function count<T>(xs: T[]): uint32 { return xs.len(); }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { count([new Item(log.clone()), fail()]); } catch (error) { return log.value.load() + 10; } return 0; }