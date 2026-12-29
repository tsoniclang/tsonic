import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { scope } from "common:threads";

function make(done: owned<Rc<Atomic<uint32>>>): () => void {
    return move(() => { done.value.fetchAdd(1); });
}

function forward(job: owned<() => void>): () => void { return move(job); }

export function main(): void {
    const done = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    scope(group => {
        group.spawn(forward(make(done.clone())));
    });
    if (done.value.load() !== 1) throw new Error("forwarded job");
}
