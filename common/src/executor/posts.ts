import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { Wake, wake } from "./broker";

class Inbox {
    accepting: boolean;
    tickets: uint64[];

    constructor() {
        this.accepting = true;
        this.tickets = [];
    }
}

// Threads can publish only a number. A late post retains no owner frame.
export class Port implements Copyable {
    private readonly inbox: Shared<Mutex<Inbox>>;
    private readonly writer: Wake;

    constructor(writer: owned<Wake>) {
        this.inbox = new Shared<Mutex<Inbox>>(new Mutex<Inbox>(new Inbox()));
        this.writer = move(writer);
    }

    post(ticket: uint64): void {
        let notify = false;
        {
            using guard = this.inbox.value.lock();
            if (!guard.value.accepting) return;
            notify = guard.value.tickets.count === 0;
            guard.value.tickets.add(ticket);
        }
        if (notify) wake(this.writer);
    }

    take(): uint64[] | null {
        using guard = this.inbox.value.lock();
        if (guard.value.tickets.count === 0) return null;
        return replace(guard.value.tickets, []);
    }

    pending(): boolean {
        using guard = this.inbox.value.lock();
        return guard.value.tickets.count !== 0;
    }

    retire(force: boolean): boolean {
        {
            using guard = this.inbox.value.lock();
            if (!guard.value.accepting) return true;
            if (!force && guard.value.tickets.count !== 0) return false;
            guard.value.accepting = false;
            guard.value.tickets.clear();
        }
        wake(this.writer);
        return true;
    }
}

export function post(port: Port, ticket: uint64): void { port.post(ticket); }
