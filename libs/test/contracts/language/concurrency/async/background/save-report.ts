import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { later } from "./turn";
import { record, notes } from "./boundary";
class Done { released: Atomic<boolean>; constructor() { this.released = new Atomic<boolean>(false); } }
class Report {
    done: Arc<Done>;
    constructor(done: owned<Arc<Done>>) { this.done = move(done); }
    @drop end(this: mut<Report>): void { record(4); this.done.value.released.store(true); }
}
async function save(n: owned<int32>, done: owned<Arc<Done>>): Task<Report> {
    record(1); await later(); record(n); return new Report(move(done));
}
function start(yes: boolean, done: Arc<Done>): void {
    yes ? (save(3, done.clone())) : save(5, done.clone());
    record(2);
}
export async function run(yes: boolean): Task<int32[]> {
    const done = new Arc<Done>(new Done());
    start(yes, done);
    while (!done.value.released.load()) await later();
    return notes();
}