import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Trace = Arc<Log>;
function mark(trace: Trace, digit: int32): void { trace.value.n.store(trace.value.n.load() * 10 + digit); }
class Pending {
    trace: Trace;
    flag: Atomic<boolean>;
    constructor(trace: Trace) { this.trace = trace.clone(); this.flag = new Atomic<boolean>(true); }
    @drop end(this: mut<Pending>): void {
        while (this.flag.load()) { mark(this.trace, 7); this.flag.store(false); }
    }
}
export function run(): int32 {
    const trace = new Arc<Log>(new Log());
    { const pending = new Pending(trace); }
    return trace.value.n.load();
}