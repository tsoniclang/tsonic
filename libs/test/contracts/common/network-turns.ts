import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { cancellable, deadline, interruptible } from "./network/turns";
import { Wake } from "./tasks/completion";
import { Waiters } from "./streams/wait";

class Payload {
    readonly releases: Rc<Atomic<uint32>>;

    constructor(releases: owned<Rc<Atomic<uint32>>>) {
        this.releases = move(releases);
    }

    @drop
    release(this: mut<Payload>): void {
        this.releases.value.store(this.releases.value.load() === 0 ? 1 : 2);
    }
}

async function pending(value: owned<Payload>, gate: owned<Wake>): Task<Payload> {
    await gate.wait();
    return move(value);
}

async function immediate(value: owned<Payload>): Task<Payload> {
    return move(value);
}

async function eof(): Task<uint8[] | null> {
    return null;
}

async function failure(): Task<uint32> {
    throw new Error("operation failed");
}

async function cancel(before: boolean): Task<void> {
    const releases = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(before));
    const changed = new Waiters();
    const work = pending(new Payload(releases.clone()), new Wake());
    const result = cancellable<Payload>(move(work), changed.clone(), closed.clone(), "cancelled");
    if (!before) {
        closed.value.store(true);
        changed.wake();
    }
    try {
        await move(result);
    } catch (error) {
        if (error.message !== "cancelled") {
            throw move(error);
        }
        if (releases.value.load() !== 1) {
            throw new Error("cancel release");
        }
        return;
    }
    throw new Error("cancel lost");
}

async function deadlines(): Task<void> {
    const releases = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    {
        const first = await deadline<Payload>(immediate(new Payload(releases.clone())), 1000);
        if (first === null || releases.value.load() !== 0) {
            throw new Error("early release");
        }
    }
    if (releases.value.load() !== 1) {
        throw new Error("winning release");
    }
    const discarded = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const work = pending(new Payload(discarded.clone()), new Wake());
    const late = await deadline<Payload>(move(work), 1);
    if (late !== null || discarded.value.load() !== 1) {
        throw new Error("timeout release");
    }
}

export async function main(): Task<void> {
    await cancel(true);
    await cancel(false);
    await deadlines();
    const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const data = await interruptible<uint8[] | null>(eof(), new Waiters(), move(closed));
    if (data !== null) {
        throw new Error("EOF");
    }
    try {
        await deadline<uint32>(failure(), 1000);
    } catch (error) {
        if (error.message !== "operation failed") {
            throw move(error);
        }
        return;
    }
    throw new Error("failure lost");
}
