import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { executor, process, slot, spawn, thread } from "common:threads";
import { drop } from "lang:classes";

class State {
    readonly value: uint32;
    constructor(value: uint32) {
        this.value = value;
    }
}
type Alias = State;

class Attempt {
    readonly count: Arc<Atomic<uint32>>;
    constructor(count: owned<Arc<Atomic<uint32>>>) {
        this.count = move(count);
    }
    @drop
    release(this: mut<Attempt>): void {
        this.count.value.store(this.count.value.load() + 1);
    }
}

function unused(attempt: Attempt): State {
    throw new Error("factory ran on a hit");
}

function recursive(): State {
    slot<State>(thread, recursive);
    return new State(0);
}

function retry(): void {
    try {
        slot<State>(thread, recursive);
    } catch {
        const answer = slot<Alias>(thread, () => new State(10));
        if (answer.value.value !== 10) {
            throw new Error("failed slot was not reset");
        }
        return;
    }
    throw new Error("recursive initialization accepted");
}

function worker(): uint32 {
    const shared = slot<State>(process, () => new State(99));
    const own = slot<State>(thread, () => new State(20));
    return shared.value.value + own.value.value;
}

export function main(): void {
    retry();
    const count = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const attempt = new Attempt(count.clone());
    const local = slot<State>(
        thread,
        move(() => unused(attempt)),
    );
    if (local.value.value !== 10 || count.value.load() !== 1) {
        throw new Error("factory disposal");
    }
    const root = slot<State>(process, () => new State(30));
    const loop = slot<State>(executor, () => new State(40));
    if (root.value.value !== 30 || loop.value.value !== 40) {
        throw new Error("scope aliasing");
    }
    const child = spawn<uint32>(worker);
    if (move(child).join() !== 50) {
        throw new Error("process and thread lifetimes");
    }
}
