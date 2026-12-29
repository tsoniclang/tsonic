import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Typed<T> { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<Typed<T>>): void { const t: T | null = null; if (t === null) add(this.log, comptime(size<T>())); if (is<string | null>(t)) add(this.log, 2); } }
function size<T>(): int32 { return 4; }
export function run(): int32 { const log = new Arc<Log>(new Log()); { const a = new Typed<int32>(log); const b = new Typed<string>(log); } return log.value.n.load(); }