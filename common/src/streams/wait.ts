import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Wake } from "../tasks/completion";
import { List, Entry } from "../events/list";

type Tickets = Shared<Mutex<List<Wake>>>;

function leave(tickets: Tickets, id: uint64): void {
    using guard = tickets.value.lock();
    guard.value.remove(id);
}

async function waitFor(first: owned<Tickets>, second: owned<Tickets | null>, signal: owned<Wake>): Task<void> {
    const id = List.appendLocked<Wake>(first, copy(signal));
    let other: uint64 = 0;
    try {
        if (second !== null) other = List.appendLocked<Wake>(second, copy(signal));
        await signal.wait();
    } finally {
        leave(first, id);
        if (second !== null && other !== 0) leave(second, other);
    }
}

export class Waiters implements Copyable {
    private readonly tickets: Tickets;

    constructor() { this.tickets = new Shared<Mutex<List<Wake>>>(new Mutex<List<Wake>>(new List<Wake>())); }

    next(): Task<void> { return waitFor(copy(this.tickets), null, new Wake()); }

    next(signal: Wake): Task<void> { return waitFor(copy(this.tickets), null, copy(signal)); }

    either(other: Waiters): Task<void> { return waitFor(copy(this.tickets), copy(other.tickets), new Wake()); }

    wake(): void {
        let pending: Shared<Entry<Wake>>[] = [];
        {
            using guard = this.tickets.value.lock();
            pending = guard.value.drain();
        }
        for (const entry of pending) entry.value.handler.wake();
    }
}

export interface Monitor {
    check(): void;
    changed(): Waiters;
}
