import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Done {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @finish end(this: owned<Done>): void { this.log.value.store(1); }
}
class Automatic {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @drop end(this: mut<Automatic>): void { this.log.value.store(this.log.value.load() + 2); }
}
function close(x: owned<Done | Automatic>): void {
    if (is<Done>(x)) move(x).end();
}
export function run(manual: boolean): int32 {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    close(manual ? new Done(log) : new Automatic(log));
    return log.value.load();
}