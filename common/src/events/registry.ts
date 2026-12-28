import type { Notice } from "./types";

type NumberListener = (code: int32) => void;

export class Warning implements ImplicitlyCopyable {
    readonly message: string;
    readonly name: string;
    readonly code: string | null;
    readonly detail: string | null;

    constructor(message: string, name: string, code: string | null, detail: string | null) {
        this.message = message;
        this.name = name;
        this.code = code;
        this.detail = detail;
    }

    line(pid: int32): string {
        const code = this.code;
        const detail = this.detail;
        const prefix = code === null ? "" : "[" + code + "] ";
        const extra = detail === null ? "" : "\n" + detail;
        return `(node:${pid}) ` + prefix + this.name + ": " + this.message + extra + "\n";
    }
}

class Handler {
    readonly id: uint64;
    readonly channel: string;
    readonly signal: int32 | null;
    readonly retired: Atomic<boolean>;
    readonly busy: Atomic<boolean>;
    readonly number: origins<NumberListener | null, number>;
    readonly notice: origins<Notice | null, notice>;

    constructor(id: uint64, channel: string, signal: int32 | null,
        number: owned<NumberListener | null>, notice: owned<Notice | null>) {
        this.id = id;
        this.channel = channel;
        this.signal = signal;
        this.retired = new Atomic<boolean>(false);
        this.busy = new Atomic<boolean>(false);
        this.number = move(number);
        this.notice = move(notice);
    }

    invoke(n: int32, event: Warning | null, nested: boolean): boolean {
        if (this.retired.load()) return false;
        if (this.busy.load()) {
            if (nested) return false;
            throw new Error("Recursive listener invocation");
        }
        this.busy.store(true);
        try {
            if (event === null) {
                if (this.number === null) throw new Error("Expected numeric listener");
                this.number(n);
            } else {
                if (this.notice === null) throw new Error("Expected notice listener");
                this.notice(event.message, event.name, event.code, event.detail);
            }
            return true;
        } finally {
            this.busy.store(false);
        }
    }
}

class Registry {
    next: uint64;
    entries: Shared<Handler>[];
    queue: Warning[];
    scheduled: boolean;
    closed: boolean;

    constructor() {
        this.next = 1;
        this.entries = [];
        this.queue = [];
        this.scheduled = false;
        this.closed = false;
    }
}

export class Ticket implements Copyable {
    private readonly state: Weak<Mutex<Registry>>;
    private readonly id: uint64;

    constructor(state: Weak<Mutex<Registry>>, id: uint64) {
        this.state = copy(state);
        this.id = id;
    }

    // The signal lease, if any, passes to the caller once.
    detach(): int32 | null {
        const state = this.state.upgrade();
        if (state === null) return null;
        let removed: Shared<Handler> | null = null;
        {
            using guard = state.value.lock();
            for (let i: uint32 = 0; i < guard.value.entries.count; i += 1) {
                if (guard.value.entries[i].value.id !== this.id) continue;
                guard.value.entries[i].value.retired.store(true);
                removed = guard.value.entries.remove(i);
                break;
            }
        }
        if (removed === null) return null;
        return removed.value.signal;
    }
}

function streamKey(fd: int32, drain: boolean): string {
    return (drain ? "drain/" : "error/") + `${fd}`;
}

export class Owner implements Copyable {
    private readonly state: Shared<Mutex<Registry>>;

    constructor() {
        this.state = new Shared<Mutex<Registry>>(new Mutex<Registry>(new Registry()));
    }

    private add(channel: string, signal: int32 | null, number: owned<NumberListener | null>,
        notice: owned<Notice | null>): Ticket {
        let id: uint64 = 0;
        {
            using guard = this.state.value.lock();
            if (guard.value.closed) throw new Error("Event owner has ended");
            id = guard.value.next;
            if (id === 0) throw new Error("Event registration limit");
            guard.value.next += 1;
            guard.value.entries.add(new Shared<Handler>(new Handler(id, channel, signal, move(number), move(notice))));
        }
        return new Ticket(this.state.weak(), id);
    }

    endingListener(before: boolean, listener: owned<NumberListener>): Ticket {
        return this.add(before ? "before" : "exit", null, move(listener), null);
    }

    failureListener(task: boolean, listener: owned<Notice>): Ticket {
        return this.add(task ? "task" : "failure", null, null, move(listener));
    }

    warningListener(listener: owned<Notice>): Ticket {
        return this.add("warning", null, null, move(listener));
    }

    streamListener(fd: int32, drain: boolean, listener: owned<Notice>): Ticket {
        return this.add(streamKey(fd, drain), null, null, move(listener));
    }

    signalListener(number: int32 | null, listener: owned<NumberListener>): Ticket {
        return this.add(number === null ? "disabled" : `signal/${number}`, number, move(listener), null);
    }

    privateListener(key: int64, listener: owned<NumberListener>): Ticket {
        return this.add(`port/${key}`, null, move(listener), null);
    }

    private snapshot(channel: string): Shared<Handler>[] {
        let entries: Shared<Handler>[] = [];
        using guard = this.state.value.lock();
        for (const entry of guard.value.entries) {
            if (entry.value.channel === channel) entries.add(copy(entry));
        }
        return move(entries);
    }

    private deliver(channel: string, code: int32, notice: Warning | null, nested: boolean): boolean {
        let called = false;
        for (const entry of this.snapshot(channel)) {
            if (entry.value.invoke(code, notice, nested)) called = true;
        }
        return called;
    }

    uncaught(message: string, task: boolean): boolean {
        const value = new Warning(message, "", null, null);
        if (task && this.deliver("task", 0, value, false)) return true;
        return this.deliver("failure", 0, value, false);
    }

    private guarded(channel: string, number: int32, notice: Warning | null): void {
        try { this.deliver(channel, number, notice, false); }
        catch (error) {
            if (!this.uncaught(error.message, false)) throw move(error);
        }
    }

    reportStream(fd: int32, drain: boolean, message: string): void {
        this.guarded(streamKey(fd, drain), 0, new Warning(message, "", null, null));
    }

    dispatchSignal(number: int32): void {
        this.guarded(`signal/${number}`, number, null);
    }

    dispatchPrivate(key: int64, code: int32): void {
        this.deliver(`port/${key}`, code, null, true);
    }

    endPrivate(key: int64): void {
        const channel = `port/${key}`;
        let retired: Shared<Handler>[] = [];
        {
            using guard = this.state.value.lock();
            let i = guard.value.entries.count;
            while (i > 0) {
                i -= 1;
                if (guard.value.entries[i].value.channel !== channel) continue;
                guard.value.entries[i].value.retired.store(true);
                retired.add(guard.value.entries.remove(i));
            }
        }
    }

    enqueue(warning: Warning): boolean {
        using guard = this.state.value.lock();
        if (guard.value.closed) throw new Error("Event owner has ended");
        guard.value.queue.add(warning);
        if (guard.value.scheduled) return false;
        guard.value.scheduled = true;
        return true;
    }

    private pending(): Warning | null {
        using guard = this.state.value.lock();
        if (guard.value.queue.count === 0) return null;
        return guard.value.queue.remove(0);
    }

    unschedule(): void {
        using guard = this.state.value.lock();
        guard.value.scheduled = false;
    }

    flush(pid: int32, write: (text: string) => void): void {
        try {
            while (true) {
                const item = this.pending();
                if (item === null) return;
                write(item.line(pid));
                this.guarded("warning", 0, item);
            }
        } finally { this.unschedule(); }
    }

    ending(before: boolean, code: int32, pid: int32, write: (text: string) => void,
        release: (number: int32) => void): void {
        if (before) this.flush(pid, write);
        try { this.deliver(before ? "before" : "exit", code, null, false); }
        finally {
            if (!before) this.close(release);
        }
    }

    close(release: (number: int32) => void): void {
        let entries: Shared<Handler>[] = [];
        {
            using guard = this.state.value.lock();
            guard.value.closed = true;
            guard.value.queue = [];
            guard.value.scheduled = false;
            entries = replace(guard.value.entries, []);
        }
        for (const entry of entries) entry.value.retired.store(true);
        for (const entry of entries) {
            const number = entry.value.signal;
            if (number !== null) release(number);
        }
    }
}
