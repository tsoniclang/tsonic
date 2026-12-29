import { Arc } from "../arc";
import { replace } from "../ownership";
import { Map } from "../collections";
import { drop } from "lang:classes";
import { Mutex } from "../mutex";
import { Queue } from "../collections/queue";
import { damaged } from "../host-failure";
import { Inbox } from "./inbox";
import type { Port } from "../executor/posts";
import { open, Gate } from "./notice";

export type Channel<T> = { sender: Sender<T>; receiver: Receiver<T> };
export type Received<T> = { value: T };

type Notice = { port: Port; ticket: uint64 };
type Notices = Map<uint64, Notice>;

class Waiting {
    private next: uint64;
    private entries: Notices | null;

    constructor() {
        this.next = 0;
        this.entries = null;
    }

    add(this: mut<Waiting>, notice: owned<Notice>): uint64 {
        if (this.next === 18446744073709551615) {
            throw new Error("Channel wait ids exhausted");
        }
        this.next += 1;
        if (this.entries === null) {
            let items = new Map<uint64, Notice>();
            items.set(this.next, move(notice));
            this.entries = move(items);
        } else {
            this.entries.set(this.next, move(notice));
        }
        return this.next;
    }

    remove(this: mut<Waiting>, id: uint64): void {
        if (this.entries !== null) {
            this.entries.remove(id);
        }
    }

    drain(this: mut<Waiting>): Notices | null {
        return replace(this.entries, null);
    }
}

// A post requests a fresh predicate check. It never transfers the job.
function notify(entries: owned<Notices | null>): void {
    if (entries === null) {
        return;
    }
    for (const entry of entries) {
        entry.value.port.post(entry.value.ticket);
    }
}

class State<T> {
    inbox: Inbox<T>;
    readers: Waiting;
    writers: Waiting;

    constructor(capacity: uint32) {
        this.inbox = new Inbox<T>(capacity);
        this.readers = new Waiting();
        this.writers = new Waiting();
    }

    blocked(sending: boolean): boolean {
        if (this.inbox.closed()) {
            return false;
        }
        return sending ? this.inbox.full() : !this.inbox.pending();
    }
}

class Link<T> {
    readonly state: Mutex<State<T>>;
    readonly readable: Gate;
    readonly writable: Gate;

    constructor(capacity: uint32) {
        this.state = new Mutex<State<T>>(new State<T>(capacity));
        this.readable = new Gate();
        this.writable = new Gate();
    }

    sent(readers: owned<Notices | null>): void {
        this.readable.notifyOne();
        notify(move(readers));
    }

    received(writers: owned<Notices | null>): void {
        this.writable.notifyOne();
        notify(move(writers));
    }

    close(abandon: boolean): void {
        let retired: Queue<T> | null = null;
        let readers: Notices | null = null;
        let writers: Notices | null = null;
        {
            let g = this.state.lock();
            if (g.value.inbox.closed() && (!abandon || !g.value.inbox.pending())) {
                return;
            }
            if (abandon) {
                retired = g.value.inbox.abandon();
            } else {
                g.value.inbox.close();
            }
            readers = g.value.readers.drain();
            writers = g.value.writers.drain();
        }
        this.readable.notifyAll();
        this.writable.notifyAll();
        notify(move(readers));
        notify(move(writers));
        // Retired jobs can release resources or reenter a channel here.
    }
}

export function channel<T>(capacity: uint32): Channel<T> {
    const link = new Arc<Link<T>>(new Link<T>(capacity));
    const sender = new Sender<T>(link.clone());
    return { sender: move(sender), receiver: new Receiver<T>(move(link)) };
}

export class Sender<T> {
    private readonly link: Arc<Link<T>>;

    constructor(link: owned<Arc<Link<T>>>) {
        this.link = move(link);
    }

    send(value: owned<T>): void {
        let readers: Notices | null = null;
        {
            let g = this.link.value.state.lock();
            while (g.value.blocked(true)) {
                this.link.value.writable.wait(g);
            }
            if (g.value.inbox.closed()) {
                throw new Error("Channel closed");
            }
            g.value.inbox.admit(move(value));
            readers = g.value.readers.drain();
        }
        this.link.value.sent(move(readers));
    }

    static start<T>(sender: Sender<T>, value: owned<T>): Task<void> {
        return writing<T>(sender.link.clone(), move(value));
    }

    close(): void {
        this.link.value.close(false);
    }

    @drop
    release(this: mut<Sender<T>>): void {
        try {
            this.close();
        } catch {
            damaged("Cannot wake readers when dropping the channel sender");
        }
    }
}

export class Receiver<T> {
    private readonly link: Arc<Link<T>>;

    constructor(link: owned<Arc<Link<T>>>) {
        this.link = move(link);
    }

    receive(): Received<T> | null {
        let writers: Notices | null = null;
        let result: Received<T>;
        {
            let g = this.link.value.state.lock();
            while (g.value.blocked(false)) {
                this.link.value.readable.wait(g);
            }
            if (!g.value.inbox.pending()) {
                return null;
            }
            result = { value: g.value.inbox.take() };
            writers = g.value.writers.drain();
        }
        this.link.value.received(move(writers));
        return move(result);
    }

    static start<T>(receiver: Receiver<T>): Task<Received<T> | null> {
        return reading<T>(receiver.link.clone());
    }

    close(): void {
        this.link.value.close(true);
    }

    @drop
    release(this: mut<Receiver<T>>): void {
        try {
            this.close();
        } catch {
            damaged("Cannot wake writers when dropping the channel receiver");
        }
    }
}

// Install the executor callback first. A change during that work is
// observed on the second check. Closing the task always unlinks its id.
async function change<T>(link: owned<Arc<Link<T>>>, sending: boolean): Task<void> {
    const { port, ticket, task } = open();
    const notice: Notice = { port: move(port), ticket };
    let id: uint64 = 0;
    let ready: Notice | null = null;
    {
        let g = link.value.state.lock();
        if (!g.value.blocked(sending)) {
            ready = move(notice);
        } else if (sending) {
            id = g.value.writers.add(move(notice));
        } else {
            id = g.value.readers.add(move(notice));
        }
    }
    // The recheck can make the wait unnecessary after open created its task.
    // Post only after unlocking. Registration ids start at one.
    if (ready !== null) {
        ready.port.post(ready.ticket);
    }
    try {
        await move(task);
    } finally {
        if (id !== 0) {
            let g = link.value.state.lock();
            if (sending) {
                g.value.writers.remove(id);
            } else {
                g.value.readers.remove(id);
            }
        }
    }
}

async function writing<T>(link: owned<Arc<Link<T>>>, value: owned<T>): Task<void> {
    let readers: Notices | null = null;
    while (true) {
        {
            let g = link.value.state.lock();
            if (g.value.inbox.closed()) {
                throw new Error("Channel closed");
            }
            if (!g.value.inbox.full()) {
                g.value.inbox.admit(move(value));
                readers = g.value.readers.drain();
                break;
            }
        }
        await change<T>(link.clone(), true);
    }
    link.value.sent(move(readers));
}

async function reading<T>(link: owned<Arc<Link<T>>>): Task<Received<T> | null> {
    let writers: Notices | null = null;
    let result: Received<T>;
    while (true) {
        {
            let g = link.value.state.lock();
            if (g.value.inbox.pending()) {
                result = { value: g.value.inbox.take() };
                writers = g.value.writers.drain();
                break;
            }
            if (g.value.inbox.closed()) {
                return null;
            }
        }
        await change<T>(link.clone(), false);
    }
    link.value.received(move(writers));
    return move(result);
}

export function sendAsync<T>(sender: Sender<T>, value: owned<T>): Task<void> {
    return Sender.start<T>(sender, move(value));
}

export function receiveAsync<T>(receiver: Receiver<T>): Task<Received<T> | null> {
    return Receiver.start<T>(receiver);
}
