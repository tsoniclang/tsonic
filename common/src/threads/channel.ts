import { drop } from "lang:classes";
import { Mutex } from "lang:threads";
import { Queue } from "../collections/queue";
import { damaged } from "../host-failure";
import { Inbox } from "./inbox";
import { Notice, Gate } from "./notice";

export type Channel<T> = { sender: Sender<T>, receiver: Receiver<T> };
export type Received<T> = { value: T };

type Notices = Map<uint64, Notice>;

class Waiting {
    private next: uint64;
    private entries: Notices | null;

    constructor() {
        this.next = 0;
        this.entries = null;
    }

    add(this: mut<Waiting>, notice: owned<Notice>): uint64 {
        if (this.next === 18446744073709551615) throw new Error("Channel wait ids exhausted");
        this.next += 1;
        if (this.entries === null) {
            let items = new Map<uint64, Notice>();
            items.set(this.next, move(notice));
            this.entries = move(items);
        } else this.entries.set(this.next, move(notice));
        return this.next;
    }

    remove(this: mut<Waiting>, id: uint64): void {
        if (this.entries !== null) this.entries.remove(id);
    }

    drain(this: mut<Waiting>): Notices | null { return replace(this.entries, null); }
}

// A post requests a fresh predicate check. It never transfers the job.
function notify(entries: owned<Notices | null>): void {
    if (entries === null) return;
    for (const entry of entries) entry.value.wake();
}

class State<T> {
    // One owner from a waiting send to a successful delivery, including
    // cancellation and failed notifications. A null job still has one item.
    inbox: Inbox<T[]>;
    readers: Waiting;
    writers: Waiting;

    constructor(capacity: uint32) {
        this.inbox = new Inbox<T[]>(capacity);
        this.readers = new Waiting();
        this.writers = new Waiting();
    }

    blocked(sending: boolean): boolean {
        if (this.inbox.closed()) return false;
        return sending ? this.inbox.full() : !this.inbox.pending();
    }
}

class Link<T> {
    readonly state: Mutex<State<T>>;
    readonly readable: Gate<State<T>>;
    readonly writable: Gate<State<T>>;

    constructor(capacity: uint32) {
        const state = new Mutex<State<T>>(new State<T>(capacity));
        this.readable = new Gate<State<T>>(state);
        this.writable = new Gate<State<T>>(state);
        this.state = move(state);
    }

    sent(readers: owned<Notices | null>): void {
        this.readable.notify(false);
        notify(move(readers));
    }

    received(writers: owned<Notices | null>): void {
        this.writable.notify(false);
        notify(move(writers));
    }

    close(abandon: boolean): void {
        let retired: Queue<T[]> | null = null;
        let readers: Notices | null = null;
        let writers: Notices | null = null;
        {
            using g = this.state.lock();
            if (g.value.inbox.closed() && (!abandon || !g.value.inbox.pending())) return;
            if (abandon) retired = g.value.inbox.abandon();
            else g.value.inbox.close();
            readers = g.value.readers.drain();
            writers = g.value.writers.drain();
        }
        this.readable.notify(true);
        this.writable.notify(true);
        notify(move(readers));
        notify(move(writers));
        // Retired jobs can release resources or reenter a channel here.
    }
}

export function channel<T>(capacity: uint32): Channel<T> {
    const link = new Shared<Link<T>>(new Link<T>(capacity));
    const sender = new Sender<T>(copy(link));
    return { sender: move(sender), receiver: new Receiver<T>(move(link)) };
}

export class Sender<T> {
    private readonly link: Shared<Link<T>>;

    constructor(link: owned<Shared<Link<T>>>) { this.link = move(link); }

    send(value: owned<T>): void {
        const pending: T[] = [move(value)];
        const space = this.link.value.writable.waitSet(this.link.value.state);
        let readers: Notices | null = null;
        {
            using g = this.link.value.state.lock();
            while (g.value.blocked(true)) space.value.wait(g);
            if (g.value.inbox.closed()) throw new Error("Channel closed");
            g.value.inbox.admit(move(pending));
            readers = g.value.readers.drain();
        }
        this.link.value.sent(move(readers));
    }

    static start<T>(sender: Sender<T>, value: owned<T>): Task<void> {
        const pending: T[] = [move(value)];
        return writing<T>(copy(sender.link), move(pending));
    }

    close(): void { this.link.value.close(false); }

    @drop
    release(this: mut<Sender<T>>): void {
        try { this.close(); }
        catch { damaged("Cannot wake readers when dropping the channel sender"); }
    }
}

export class Receiver<T> {
    private readonly link: Shared<Link<T>>;

    constructor(link: owned<Shared<Link<T>>>) { this.link = move(link); }

    receive(): Received<T> | null {
        const item = this.link.value.readable.waitSet(this.link.value.state);
        let writers: Notices | null = null;
        let delivery: T[];
        {
            using g = this.link.value.state.lock();
            while (g.value.blocked(false)) item.value.wait(g);
            if (!g.value.inbox.pending()) return null;
            delivery = g.value.inbox.take();
            writers = g.value.writers.drain();
        }
        this.link.value.received(move(writers));
        return { value: delivery.remove(0) };
    }

    static start<T>(receiver: Receiver<T>): Task<Received<T> | null> {
        return reading<T>(copy(receiver.link));
    }

    close(): void { this.link.value.close(true); }

    @drop
    release(this: mut<Receiver<T>>): void {
        try { this.close(); }
        catch { damaged("Cannot wake writers when dropping the channel receiver"); }
    }
}

// Install the executor callback first. A change during that work is
// observed on the second check. Closing the task always unlinks its id.
async function change<T>(link: owned<Shared<Link<T>>>, sending: boolean): Task<void> {
    const { notice, task } = Notice.open();
    let id: uint64 = 0;
    {
        using g = link.value.state.lock();
        if (!g.value.blocked(sending)) return;
        if (sending) id = g.value.writers.add(move(notice));
        else id = g.value.readers.add(move(notice));
    }
    try { await move(task); }
    finally {
        using g = link.value.state.lock();
        if (sending) g.value.writers.remove(id);
        else g.value.readers.remove(id);
    }
}

async function writing<T>(link: owned<Shared<Link<T>>>, pending: owned<T[]>): Task<void> {
    let readers: Notices | null = null;
    while (true) {
        {
            using g = link.value.state.lock();
            if (g.value.inbox.closed()) throw new Error("Channel closed");
            if (!g.value.inbox.full()) {
                g.value.inbox.admit(move(pending));
                readers = g.value.readers.drain();
                break;
            }
        }
        await change<T>(copy(link), true);
    }
    link.value.sent(move(readers));
}

async function reading<T>(link: owned<Shared<Link<T>>>): Task<Received<T> | null> {
    let writers: Notices | null = null;
    let delivery: T[];
    while (true) {
        {
            using g = link.value.state.lock();
            if (g.value.inbox.pending()) {
                delivery = g.value.inbox.take();
                writers = g.value.writers.drain();
                break;
            }
            if (g.value.inbox.closed()) return null;
        }
        await change<T>(copy(link), false);
    }
    link.value.received(move(writers));
    return { value: delivery.remove(0) };
}

export function sendAsync<T>(sender: Sender<T>, value: owned<T>): Task<void> {
    return Sender.start<T>(sender, move(value));
}

export function receiveAsync<T>(receiver: Receiver<T>): Task<Received<T> | null> {
    return Receiver.start<T>(receiver);
}
