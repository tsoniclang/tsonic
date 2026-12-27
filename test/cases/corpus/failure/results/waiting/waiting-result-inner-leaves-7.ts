type Log = Shared<Atomic<int32>>;
function note(log: Log, digit: int32): void { log.value.store(log.value.load() * 10 + digit); }
class Mark { log: Log; digit: int32; constructor(log: Log, digit: int32) { if (digit === 0) throw new Error("zero"); this.log = copy(log); this.digit = digit; } @drop end(this: mut<Mark>): void { note(this.log, this.digit); } }
function eat(mark: owned<Mark>): void {}
function make(log: Log, digit: int32): Mark { try { return new Mark(log, digit); } finally { const other = new Mark(log, 2); try { } finally { const third = new Mark(log, digit - 1); } } }
export function run(digit: int32): int32 { const log = new Shared<Atomic<int32>>(new Atomic<int32>(0)); try { const mark = make(log, digit); note(log, mark.digit); return log.value.load(); } catch { note(log, 9); } return log.value.load(); }