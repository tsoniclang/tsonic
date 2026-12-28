import { scope } from "common:threads";
import { Atomic } from "lang:threads";

function make(done: owned<Shared<Atomic<uint32>>>): () => void {
    return move(() => { done.value.fetchAdd(1); });
}

function forward(job: owned<() => void>): () => void { return move(job); }

export function main(): void {
    const done = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    scope(group => {
        group.spawn(forward(make(copy(done))));
    });
    if (done.value.load() !== 1) throw new Error("forwarded job");
}
