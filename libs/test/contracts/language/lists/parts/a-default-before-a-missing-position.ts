import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Count { n: int32; constructor() { this.n = 0; } }
function mark(log: Arc<Atomic<int32>>): int32 { log.value.store(log.value.load() + 1); return 5; }
function use(log: Arc<Atomic<int32>>, xs: owned<int32[]>): int32 { const [a = mark(log), b] = move(xs); return a + b; }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { return use(log, []); } catch (error) { return log.value.load() * 100; } }