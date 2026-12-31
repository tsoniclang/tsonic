class Log { n: int32; constructor() { this.n = 0; } }
class Item { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop close(this: mut<Item>): void { this.log.n = this.log.n * 10 + 1; } }
class Other { log: mut<Log, log>; constructor(log: mut<Log>) { this.log = log; } @drop close(this: mut<Other>): void { this.log.n = this.log.n * 10 + 2; } }
class Count { n: int32; constructor() { this.n = 0; } }
function f(log: mut<Log>, count: mut<Count>, b: boolean) { try { try { if (b) return new Item(log); } finally { count.n += 5; } return new Other(log); } finally { count.n += 1; throw new Error("x"); } }
export function run(b: boolean): int32 { let log = new Log(); let count = new Count(); try { f(log, count, b); } catch { } return log.n * 10 + count.n; }