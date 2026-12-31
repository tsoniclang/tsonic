class Log { n: int32; constructor() { this.n = 0; } }
class Item { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop close(this: mut<Item>): void { this.log.n = this.log.n * 10 + 1; } }
class Other { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop close(this: mut<Other>): void { this.log.n = this.log.n * 10 + 2; } }
function f(log: mut<Log>, b: boolean) { try { try { if (b) return new Item(log); } finally { if (b) throw new Error("3"); } return new Other(log); } finally { throw new Error("x"); } }
export function run(b: boolean): int32 { let log = new Log(); try { f(log, b); } catch { } return log.n; }