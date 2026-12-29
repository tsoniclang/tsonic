import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { Wake } from "../tasks/completion";
import { Waiters } from "../streams/wait";
import { start } from "../timers/wait";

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

export class Turns implements Clone {
    private readonly queue: Rc<Mutex<Queue>>;

    constructor() {
        this.queue = new Rc<Mutex<Queue>>(new Mutex<Queue>(new Queue()));
    }

    idle(): boolean {
        let guard = this.queue.value.lock();
        return guard.value.active === null;
    }

    join(): uint64 {
        let guard = this.queue.value.lock();
        const id = guard.value.next;
        guard.value.next += 1;
        if (guard.value.active === null) {
            guard.value.active = id;
        } else {
            guard.value.items.push(new Ticket(id));
        }
        return id;
    }

    wait(id: uint64): Task<void> | null {
        let guard = this.queue.value.lock();
        const active = guard.value.active;
        if (active !== null && active === id) {
            return null;
        }
        let i: uint32 = 0;
        while (i < guard.value.items.len()) {
            if (guard.value.items[i].number === id) {
                return guard.value.items[i].ready.next();
            }
            i += 1;
        }
        throw new Error("ERR_INVALID_STATE: Unknown operation");
    }

    private remove(id: uint64): Ticket | null {
        let guard = this.queue.value.lock();
        const active = guard.value.active;
        if (active !== null && active === id) {
            if (guard.value.items.len() === 0) {
                guard.value.active = null;
            } else {
                const next = guard.value.items.remove(0);
                guard.value.active = next.number;
                return move(next);
            }
            return null;
        }
        let i: uint32 = 0;
        while (i < guard.value.items.len()) {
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
        if (next !== null) {
            next.ready.wake();
        }
    }
}

async function signal<T>(work: owned<Task<T>>, changed: owned<Wake>): Task<T[]> {
    try {
        return [await move(work)];
    } finally {
        changed.wake();
    }
}

export function interruptible<T>(
    work: owned<Task<T>>,
    abort: owned<Waiters>,
    closed: owned<Rc<Atomic<boolean>>>,
): Task<T> {
    return cancellable<T>(move(work), move(abort), move(closed), "ABORT_ERR: Connection aborted");
}

export async function cancellable<T>(
    work: owned<Task<T>>,
    abort: owned<Waiters>,
    closed: owned<Rc<Atomic<boolean>>>,
    message: string,
): Task<T> {
    if (closed.value.load()) {
        throw new Error(message);
    }
    let delivery: T[];
    {
        const source = move(abort);
        const done = new Wake();
        const wait = source.next(done);
        const observed = signal<T>(move(work), move(done));
        await move(wait);
        if (closed.value.load()) {
            throw new Error(message);
        }
        delivery = await move(observed);
    }
    return delivery.remove(0);
}

// Both contenders finish on the same executor. No wait separates the test and publication.
function publish(ready: Wake, winner: Rc<Atomic<uint32>>, index: uint32): void {
    if (winner.value.load() !== 0) {
        return;
    }
    winner.value.store(index);
    ready.wake();
}

async function finish<T>(work: owned<Task<T>>, ready: owned<Wake>, winner: owned<Rc<Atomic<uint32>>>): Task<T[]> {
    try {
        return [await move(work)];
    } finally {
        publish(ready, winner, 1);
    }
}

async function expire(milliseconds: uint32, ready: owned<Wake>, winner: owned<Rc<Atomic<uint32>>>): Task<void> {
    try {
        await start(milliseconds, true);
    } finally {
        publish(ready, winner, 2);
    }
}

async function completed(work: owned<Task<void>>): Task<boolean> {
    await move(work);
    return true;
}

export async function deadline<T>(work: owned<Task<T>>, milliseconds: uint32): Task<T | null> {
    let delivery: T[];
    {
        const ready = new Wake();
        const winner = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
        const wait = ready.wait();
        const result = finish<T>(move(work), ready.clone(), winner.clone());
        const alarm = expire(milliseconds, move(ready), winner.clone());
        await move(wait);
        if (winner.value.load() === 2) {
            await move(alarm);
            return null;
        }
        delivery = await move(result);
    }
    return delivery.remove(0);
}

export async function within(work: owned<Task<void>>, milliseconds: uint32): Task<boolean> {
    const success = await deadline<boolean>(completed(move(work)), milliseconds);
    return success !== null;
}

export function delay(milliseconds: uint32): Task<void> {
    return start(milliseconds, true);
}
