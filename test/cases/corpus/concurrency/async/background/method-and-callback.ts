import { later } from "./turn";
import { record, drain } from "./boundary";
class Writes {
    count: Atomic<int32>;
    constructor() { this.count = new Atomic<int32>(0); }
    finish(): void { this.count.store(this.count.load() + 1); }
}
class Report {
    async save(this: owned<Report>, done: owned<Shared<Writes>>): Task<void> {
        await later(); record(7); done.value.finish();
    }
}
function fire(action: () => void): void { action(); }
export async function run(): Task<int32> {
    const done = new Shared<Writes>(new Writes());
    const write = async (signal: owned<Shared<Writes>>): Task<void> => {
        await later(); record(5); signal.value.finish();
    };
    fire(() => { new Report().save(copy(done)); }); write(copy(done)); later();
    while (done.value.count.load() < 2) await later();
    return drain();
}