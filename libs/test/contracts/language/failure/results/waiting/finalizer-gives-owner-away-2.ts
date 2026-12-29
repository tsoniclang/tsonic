import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
type Log = Arc<Atomic<int32>>;
function note(log: Log, digit: int32): void { log.value.store(log.value.load() * 10 + digit); }
class Mark { log: Log; digit: int32; constructor(log: Log, digit: int32) { if (digit === 0) throw new Error("zero"); this.log = log.clone(); this.digit = digit; } @drop end(this: mut<Mark>): void { note(this.log, this.digit); } }
function eat(mark: owned<Mark>): void {}
function make(log: Log, digit: int32): Mark { let first = new Mark(log, 1); try { const second = new Mark(log, digit); if (digit > 4) return new Mark(log, 5); const third = new Mark(log, digit - 2); } finally { note(log, 4); eat(move(first)); const last = new Mark(log, 6); } return new Mark(log, 3); }
export function run(digit: int32): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { const mark = make(log, digit); note(log, mark.digit); return log.value.load(); } catch { note(log, 9); } return log.value.load(); }