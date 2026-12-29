import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Plain<N extends comptime<int32>> { x: int32; constructor() { this.x = 0; } @drop end(this: mut<Plain<N>>): void { if (comptime(N === 3)) this.x = 2; } }
function made(): int32 { const c = new Plain<3>(); return 4; }
export function run(): int32 { const log = new Arc<Log>(new Log()); { add(log, comptime(made())); } return log.value.n.load(); }