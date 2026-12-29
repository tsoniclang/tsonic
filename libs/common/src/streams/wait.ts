import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { Wake } from "../tasks/completion";
import { List, Entry } from "../events/list";

type Tickets = Rc<Mutex<List<Wake>>>;

function leave(tickets: Tickets, id: uint64): void {
    let guard = tickets.value.lock();
    guard.value.remove(id);
}

async function waitFor(first: owned<Tickets>, second: owned<Tickets | null>, signal: owned<Wake>): Task<void> {
    const id = List.appendLocked<Wake>(first, signal.clone());
    let other: uint64 = 0;
    try {
        if (second !== null) {
            other = List.appendLocked<Wake>(second, signal.clone());
        }
        await signal.wait();
    } finally {
        leave(first, id);
        if (second !== null && other !== 0) {
            leave(second, other);
        }
    }
}

export class Waiters implements Clone {
    private readonly tickets: Tickets;

    constructor() {
        this.tickets = new Rc<Mutex<List<Wake>>>(new Mutex<List<Wake>>(new List<Wake>()));
    }

    next(): Task<void> {
        return waitFor(this.tickets.clone(), null, new Wake());
    }

    next(signal: Wake): Task<void> {
        return waitFor(this.tickets.clone(), null, signal.clone());
    }

    either(other: Waiters): Task<void> {
        return waitFor(this.tickets.clone(), other.tickets.clone(), new Wake());
    }

    wake(): void {
        let pending: Rc<Entry<Wake>>[] = [];
        {
            let guard = this.tickets.value.lock();
            pending = guard.value.drain();
        }
        for (const entry of pending) {
            entry.value.handler.wake();
        }
    }
}

export interface Monitor {
    check(): void;
    changed(): Waiters;
}
