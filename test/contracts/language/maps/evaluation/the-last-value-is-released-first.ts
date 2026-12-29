import { Map } from "common:collections";
class Log { n: uint32; constructor() { this.n = 0; } }
class Item { log: mut<Log, log>; k: uint32; constructor(log: mut<Log>, k: uint32) { this.log = log; this.k = k; } @drop close(this: mut<Item>): void { this.log.n = this.log.n * 10 + this.k; } }
function made(): uint32 { let log = new Log(); { let a = new Map<string, Item>(); a.set("a", new Item(log, 1)); } return log.n; }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }