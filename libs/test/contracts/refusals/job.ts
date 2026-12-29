import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { scope } from "common:threads";
import { Send } from "lang:capabilities";
import { once } from "lang:ownership";

type Job = once<() => void> & Send;

function make(done: owned<Arc<Atomic<uint32>>>): Job {
    return move(() => {
        done.value.fetchAdd(1);
    });
}

function forward(job: owned<Job>): Job {
    return move(job);
}

export function main(): void {
    const done = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    scope(group => {
        group.spawn(forward(make(done.clone())));
    });
    if (done.value.load() !== 1) throw new Error("forwarded job");
}
