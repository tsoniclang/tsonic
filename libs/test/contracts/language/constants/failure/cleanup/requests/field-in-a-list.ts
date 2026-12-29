import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
const four: int32 = two() + 2; function two(): int32 { return 2; }
class Plain { x: int32; constructor() { this.x = 0; } @drop end(this: mut<Plain>): void { if (comptime(four === 4)) this.x = four; } }
class Around { p: Plain; constructor(p: owned<Plain>) { this.p = move(p); } }
function mk(): Around { return new Around(new Plain()); }
function made(): int32 { const c: Around[] = [mk()]; return 4; }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): int32 { const log = new Arc<Log>(new Log()); { add(log, int32(m)); } return log.value.n.load(); }