import { Wake } from "../events/wake";
import { Waiters } from "../streams/wait";
import { start } from "platform:timer";

class Ticket {
    readonly number: uint64;
    readonly ready: Waiters;

    constructor(number: uint64) {
        this.number = number;
        this.ready = new Waiters();
    }
}

class Queue {
    next: uint64;
    active: uint64 | null;
    items: Ticket[];

    constructor() {
        this.next = 0;
        this.active = null;
        this.items = [];
    }
}

export class Turns implements Copyable {
    private readonly queue: Shared<Mutex<Queue>>;

    constructor() {
        this.queue = new Shared<Mutex<Queue>>(new Mutex<Queue>(new Queue()));
    }

    idle(): boolean {
        using guard = this.queue.value.lock();
        return guard.value.active === null;
    }

    join(): uint64 {
        using guard = this.queue.value.lock();
        const id = guard.value.next;
        guard.value.next += 1;
        if (guard.value.active === null) guard.value.active = id;
        else guard.value.items.add(new Ticket(id));
        return id;
    }

    wait(id: uint64): Task<void> | null {
        using guard = this.queue.value.lock();
        if (guard.value.active !== null && guard.value.active === id) return null;
        let i: uint32 = 0;
        while (i < guard.value.items.count) {
            if (guard.value.items[i].number === id) return guard.value.items[i].ready.next();
            i += 1;
        }
        throw new Error("ERR_INVALID_STATE: Unknown operation");
    }

    private remove(id: uint64): Ticket | null {
        using guard = this.queue.value.lock();
        if (guard.value.active !== null && guard.value.active === id) {
            if (guard.value.items.count === 0) guard.value.active = null;
            else {
                const next = guard.value.items.remove(0);
                guard.value.active = next.number;
                return move(next);
            }
            return null;
        }
        let i: uint32 = 0;
        while (i < guard.value.items.count) {
            if (guard.value.items[i].number === id) {
                guard.value.items.remove(i);
                return null;
            }
            i += 1;
        }
        return null;
    }

    leave(id: uint64): void {
        const next = this.remove(id);
        if (next !== null) next.ready.wake();
    }
}

async function signal<T>(work: owned<Task<T>>, changed: owned<Wake>): Task<T> {
    try {
        return await move(work);
    } finally {
        changed.wake();
    }
}

export async function interruptible<T>(
    work: owned<Task<T>>, abort: owned<Waiters>, closed: owned<Shared<Atomic<boolean>>>
): Task<T> {
    if (closed.value.load()) throw new Error("ABORT_ERR: Connection aborted");
    const done = new Wake();
    const wait = abort.next(done);
    const observed = signal<T>(move(work), move(done));
    await move(wait);
    if (closed.value.load()) throw new Error("ABORT_ERR: Connection aborted");
    return await move(observed);
}

// All contenders complete on the same loop, with no wait between reading and writing the winner.
async function finish(
    work: owned<Task<void>>, ready: owned<Wake>, winner: owned<Shared<Atomic<uint32>>>, index: uint32
): Task<void> {
    try {
        await move(work);
    } finally {
        if (winner.value.load() === 0) {
            winner.value.store(index);
            ready.wake();
        }
    }
}

export async function within(work: owned<Task<void>>, milliseconds: uint32): Task<boolean> {
    const ready = new Wake();
    const winner = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const wait = ready.wait();
    const result = finish(move(work), copy(ready), copy(winner), 1);
    const alarm = finish(start(milliseconds, true), move(ready), copy(winner), 2);
    await move(wait);
    if (winner.value.load() === 2) {
        await move(alarm);
        return false;
    }
    await move(result);
    return true;
}

export function delay(milliseconds: uint32): Task<void> {
    return start(milliseconds, true);
}
