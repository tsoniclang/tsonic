import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
function f(way: int32): int32 { const log = new Arc<Log>(new Log()); let all: Arc<K>[] = [new Arc<K>(new K(log, 0)), new Arc<K>(new K(log, 1)), new Arc<K>(new K(log, 2)), new Arc<K>(new K(log, 3))]; const more = new Arc<K>(new K(log, 8)); if (way === 0) all.clear(); if (way === 1) all.resize(1, more); if (way === 2) all = []; if (way === 3) all.resize(4, more); add(log, 9); return log.value.n.load(); }
export function run(): int32[] { return [f(0), f(1), f(2), f(3)]; }