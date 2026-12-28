import { NativeSignal, nativeSignal, nativeWait, nativeWake } from "../events/wake";

class Tickets {
    pending: NativeSignal[];

    constructor() { this.pending = []; }
}

function enter(tickets: Shared<Mutex<Tickets>>, signal: NativeSignal): void {
    using guard = tickets.value.lock();
    guard.value.pending.add(signal);
}

function leave(tickets: Shared<Mutex<Tickets>>, signal: NativeSignal): void {
    using guard = tickets.value.lock();
    let index: uint32 = 0;
    while (index < guard.value.pending.count) {
        if (guard.value.pending[index] === signal) {
            guard.value.pending.remove(index);
            return;
        }
        index += 1;
    }
}

async function waitFor(
    first: owned<Shared<Mutex<Tickets>>>, second: owned<Shared<Mutex<Tickets>> | null>, signal: NativeSignal
): Task<void> {
    try {
        await nativeWait(signal);
    } finally {
        leave(first, signal);
        if (second !== null) leave(second, signal);
    }
}

export class Waiters implements Copyable {
    private readonly tickets: Shared<Mutex<Tickets>>;

    constructor() { this.tickets = new Shared<Mutex<Tickets>>(new Mutex<Tickets>(new Tickets())); }

    next(): Task<void> { return this.next(nativeSignal()); }

    next(signal: NativeSignal): Task<void> {
        enter(this.tickets, signal);
        return waitFor(copy(this.tickets), null, signal);
    }

    either(other: Waiters): Task<void> {
        const signal = nativeSignal();
        enter(this.tickets, signal);
        enter(other.tickets, signal);
        return waitFor(copy(this.tickets), copy(other.tickets), signal);
    }

    wake(): void {
        let pending: NativeSignal[] = [];
        {
            using guard = this.tickets.value.lock();
            pending = replace(guard.value.pending, []);
        }
        for (const signal of pending) nativeWake(signal);
    }
}

export interface Monitor {
    check(): void;
    changed(): Waiters;
}
