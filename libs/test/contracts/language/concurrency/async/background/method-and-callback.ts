import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { later } from "./turn";
import { record, drain } from "./boundary";
class Writes {
    count: Atomic<int32>;
    constructor() { this.count = new Atomic<int32>(0); }
    finish(): void { this.count.store(this.count.load() + 1); }
}
class Report {
    async save(this: owned<Report>, done: owned<Arc<Writes>>): Task<void> {
        await later(); record(7); done.value.finish();
    }
}
function fire(action: () => void): void { action(); }
export async function run(): Task<int32> {
    const done = new Arc<Writes>(new Writes());
    const write = async (signal: owned<Arc<Writes>>): Task<void> => {
        await later(); record(5); signal.value.finish();
    };
    fire(() => { new Report().save(done.clone()); }); write(done.clone()); later();
    while (done.value.count.load() < 2) await later();
    return drain();
}