import { Wake } from "../events/wake";
import { List, Entry } from "../events/list";

type Tickets = Shared<Mutex<List<Wake>>>;

function enter(tickets: Tickets, signal: Wake): uint64 {
    using guard = tickets.value.lock();
    return guard.value.append(copy(signal));
}

function leave(tickets: Tickets, id: uint64): void {
    using guard = tickets.value.lock();
    guard.value.remove(id);
}

async function waitFor(first: owned<Tickets>, second: owned<Tickets | null>, signal: owned<Wake>): Task<void> {
    const id = enter(first, signal);
    let other: uint64 = 0;
    try {
        if (second !== null) other = enter(second, signal);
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
