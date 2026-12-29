import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { double } from "helpers";
interface Shape { area(): int32; }
class Tile implements Shape { area(): int32 { return 2; } }
class Tracker { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Log = Arc<Tracker>;
class Marker {
    log: Log;
    constructor(log: Log) { this.log = log.clone(); }
    @drop stop(this: mut<Marker>): void { this.log.value.n.store(this.log.value.n.load() + 10); }
}
class Action {
    log: Log;
    constructor(log: Log) { this.log = log.clone(); }
    @finish run(this: owned<Action>): void { this.log.value.n.store(1); }
}
function apply<T extends Shape>(x: T): int32 { return x.area(); }
function read(x: Shape): int32 { return x.area(); }
function call(f: () => int32): int32 { return f(); }
function choose(a: mut<int32>, b: mut<int32>, flag: boolean): mut<int32, a | b> {
    if (flag) return a;
    return b;
}
export function run(flag: boolean): int32 {
    const log = new Arc<Tracker>(new Tracker());
    let a = apply(new Tile());
    let b = read(new Tile());
    {
        const marker = new Marker(log);
        const action = new Action(log);
        move(action).run();
        let chosen: mut<int32> = choose(a, b, flag);
        chosen += double(call(() => 2));
    }
    return log.value.n.load() * 100 + a * 10 + b;
}