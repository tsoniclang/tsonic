import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Map } from "common:collections";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Box<N extends comptime<int32>> { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<Box<N>>): void { if (comptime(N === 0)) add(this.log, 1); else add(this.log, comptime(N + 1)); } }
export function run(): int32 { const log = new Arc<Log>(new Log()); { let m = new Map<int32, Box<3>>(); m.set(1, new Box<3>(log)); } return log.value.n.load(); }