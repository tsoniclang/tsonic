class Done {
    log: Shared<Atomic<int32>>;
    constructor(log: Shared<Atomic<int32>>) { this.log = copy(log); }
    @finish end(this: owned<Done>): void { this.log.value.store(1); }
}
class Automatic {
    log: Shared<Atomic<int32>>;
    constructor(log: Shared<Atomic<int32>>) { this.log = copy(log); }
    @drop end(this: mut<Automatic>): void { this.log.value.store(this.log.value.load() + 2); }
}
function close(x: owned<Done | Automatic>): void {
    if (is<Done>(x)) move(x).end();
}
export function run(manual: boolean): int32 {
    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    close(manual ? new Done(log) : new Automatic(log));
    return log.value.load();
}