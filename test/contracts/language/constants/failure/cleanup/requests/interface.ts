import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Box<N extends comptime<int32>> { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<Box<N>>): void { if (comptime(N === 0)) add(this.log, 1); else add(this.log, comptime(N + 1)); } }
interface I { n(): int32; }
class Im<N extends comptime<int32>> implements I { b: Box<N>; constructor(log: Arc<Log>) { this.b = new Box<N>(log); } n(): int32 { return comptime(N + 1); } @drop end(this: mut<Im<N>>): void { add(this.b.log, comptime(N + 2)); } }
export function run(): int32 { const log = new Arc<Log>(new Log()); { const i: I = new Im<3>(log); } return log.value.n.load(); }