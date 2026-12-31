import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { Wake } from "../tasks/completion";
import { Waiters } from "../streams/wait";
import { background } from "../tasks";
import { replace } from "../ownership";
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

// A winning task carries one value, including when T itself is nullable.
// The alarm carries no value. A late publication keeps its own inputs.
class Outcome<T> {
    settled: boolean;
    delivery: T[];
    failure: Error | null;

    constructor() {
        this.settled = false;
        this.delivery = [];
        this.failure = null;
    }
}

type Race<T> = Rc<Mutex<Outcome<T>>>;

function publish<T>(race: Race<T>, ready: Wake, value: owned<T[]>, failure: owned<Error | null>): void {
    {
        let guard = race.value.lock();
        if (guard.value.settled) {
            return;
        }
        guard.value.settled = true;
        guard.value.delivery = move(value);
        guard.value.failure = move(failure);
    }
    ready.wake();
}

async function finish<T>(work: owned<Task<T>>, ready: owned<Wake>, race: owned<Race<T>>): Task<void> {
    let value: T[];
    try {
        value = [await move(work)];
    } catch (error) {
        publish<T>(race, ready, [], move(error));
        return;
    }
    publish<T>(race, ready, move(value), null);
}

async function completed(work: owned<Task<void>>): Task<boolean> {
    await move(work);
    return true;
}

export async function deadline<T>(work: owned<Task<T>>, milliseconds: uint32): Task<T | null> {
    const ready = new Wake();
    const race = new Rc<Mutex<Outcome<T>>>(new Mutex<Outcome<T>>(new Outcome<T>()));
    const stop = background(finish<T>(move(work), ready.clone(), race.clone()));
    try {
        const alarm = race.clone();
        const due = ready.clone();
        const detach = start(
            milliseconds,
            true,
            move((error: owned<Error | null>): void => {
                publish<T>(alarm, due, [], move(error));
            }),
        );
        try {
            await ready.wait();
        } finally {
            detach();
        }
    } finally {
        stop();
    }
    let delivery: T[];
    let failure: Error | null;
    {
        let guard = race.value.lock();
        delivery = replace(guard.value.delivery, []);
        failure = replace(guard.value.failure, null);
    }
    if (failure !== null) {
        throw move(failure);
    }
    if (delivery.len() === 0) {
        return null;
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
