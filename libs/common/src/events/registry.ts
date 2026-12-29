import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { Rc, Weak } from "../rc";
import { Clone, Copy } from "lang:capabilities";

import { claim } from "../host-failure";
import { List, Entry } from "./list";
import { Queue } from "../collections/queue";
import type { Notice } from "./types";

type NumberListener = (code: int32) => void;

export class Warning implements Copy {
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
    readonly channel: string;
    readonly signal: int32 | null;
    readonly busy: Atomic<boolean>;
    readonly number: origins<NumberListener | null, number>;
    readonly notice: origins<Notice | null, notice>;

    constructor(
        channel: string,
        signal: int32 | null,
        number: owned<NumberListener | null>,
        notice: owned<Notice | null>,
    ) {
        this.channel = channel;
        this.signal = signal;
        this.busy = new Atomic<boolean>(false);
        this.number = move(number);
        this.notice = move(notice);
    }

    invoke(n: int32, event: Warning | null, nested: boolean): boolean {
        if (this.busy.load()) {
            if (nested) {
                return false;
            }
            throw new Error("Recursive listener invocation");
        }
        this.busy.store(true);
        try {
            if (event === null) {
                if (this.number === null) {
                    throw new Error("Expected numeric listener");
                }
                this.number(n);
            } else {
                if (this.notice === null) {
                    throw new Error("Expected notice listener");
                }
                this.notice(event.message, event.name, event.code, event.detail);
            }
            return true;
        } finally {
            this.busy.store(false);
        }
    }
}

class Registry {
    listeners: List<Handler>;
    queue: Queue<Warning>;
    scheduled: boolean;
    lastKey: int64;
    closed: boolean;

    constructor() {
        this.listeners = new List<Handler>();
        this.queue = new Queue<Warning>();
        this.scheduled = false;
        this.lastKey = 0;
        this.closed = false;
    }
}

export class Ticket implements Clone {
    private readonly state: Weak<Mutex<Registry>>;
    private readonly id: uint64;

    constructor(state: Weak<Mutex<Registry>>, id: uint64) {
        this.state = state.clone();
        this.id = id;
    }

    // The signal lease, if any, passes to the caller once.
    detach(): int32 | null {
        const state = this.state.upgrade();
        if (state === null) {
            return null;
        }
        let removed: Rc<Entry<Handler>> | null = null;
        {
            let guard = state.value.lock();
            removed = guard.value.listeners.remove(this.id);
        }
        if (removed === null) {
            return null;
        }
        return removed.value.handler.signal;
    }
}

function streamKey(fd: int32, drain: boolean): string {
    return (drain ? "drain/" : "error/") + `${fd}`;
}

export class Owner implements Clone {
    private readonly state: Rc<Mutex<Registry>>;

    constructor() {
        this.state = new Rc<Mutex<Registry>>(new Mutex<Registry>(new Registry()));
    }

    private add(
        channel: string,
        signal: int32 | null,
        number: owned<NumberListener | null>,
        notice: owned<Notice | null>,
    ): Ticket {
        let id: uint64 = 0;
        {
            let guard = this.state.value.lock();
            if (guard.value.closed) {
                throw new Error("Event owner has ended");
            }
            id = guard.value.listeners.append(new Handler(channel, signal, move(number), move(notice)));
        }
        return new Ticket(this.state.downgrade(), id);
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

    privateKey(): int64 {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            throw new Error("Event owner has ended");
        }
        if (guard.value.lastKey === 9223372036854775807) {
            throw new Error("Private channel limit reached");
        }
        guard.value.lastKey += 1;
        return guard.value.lastKey;
    }

    privateListener(key: int64, listener: owned<NumberListener>): Ticket {
        return this.add(`port/${key}`, null, move(listener), null);
    }

    private snapshot(): Rc<Rc<Entry<Handler>>[]> {
        let guard = this.state.value.lock();
        return guard.value.listeners.snapshot();
    }

    private deliver(channel: string, code: int32, notice: Warning | null, nested: boolean): boolean {
        let called = false;
        const entries = this.snapshot();
        for (const entry of entries.value) {
            if (entry.value.id.load() === 0 || entry.value.handler.channel !== channel) {
                continue;
            }
            if (entry.value.handler.invoke(code, notice, nested)) {
                called = true;
            }
        }
        return called;
    }

    uncaught(message: string, task: boolean): boolean {
        const value = new Warning(message, "", null, null);
        if (task && this.deliver("task", 0, value, false)) {
            return true;
        }
        return this.deliver("failure", 0, value, false);
    }

    offer(error: owned<Error>, task: boolean): void {
        let report = move(error);
        if (!claim(report)) {
            throw move(report);
        }
        try {
            if (this.uncaught(report.message, task)) {
                return;
            }
        } catch (failure) {
            let replacement = move(failure);
            claim(replacement);
            throw move(replacement);
        }
        throw move(report);
    }

    private guarded(channel: string, number: int32, notice: Warning | null): void {
        try {
            this.deliver(channel, number, notice, false);
        } catch (error) {
            this.offer(move(error), false);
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
        const entries = this.snapshot();
        for (const entry of entries.value) {
            if (entry.value.handler.channel === channel) {
                const ticket = new Ticket(this.state.downgrade(), entry.value.id.load());
                ticket.detach();
            }
        }
    }

    enqueue(warning: Warning): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            throw new Error("Event owner has ended");
        }
        guard.value.queue.push(warning);
        if (guard.value.scheduled) {
            return false;
        }
        guard.value.scheduled = true;
        return true;
    }

    private pending(): Warning | null {
        let guard = this.state.value.lock();
        if (!guard.value.queue.hasValue()) {
            return null;
        }
        return guard.value.queue.take();
    }

    unschedule(): void {
        let guard = this.state.value.lock();
        guard.value.scheduled = false;
    }

    flush(pid: int32, write: (text: string) => void): void {
        try {
            while (true) {
                const item = this.pending();
                if (item === null) {
                    return;
                }
                write(item.line(pid));
                this.guarded("warning", 0, item);
            }
        } finally {
            this.unschedule();
        }
    }

    ending(
        before: boolean,
        code: int32,
        pid: int32,
        write: (text: string) => void,
        release: (number: int32) => void,
    ): void {
        if (before) {
            this.flush(pid, write);
        }
        try {
            this.deliver(before ? "before" : "exit", code, null, false);
        } finally {
            if (!before) {
                this.close(release);
            }
        }
    }

    close(release: (number: int32) => void): void {
        let entries: Rc<Entry<Handler>>[] = [];
        {
            let guard = this.state.value.lock();
            guard.value.closed = true;
            guard.value.queue.clear();
            guard.value.scheduled = false;
            entries = guard.value.listeners.drain();
        }
        for (const entry of entries) {
            const number = entry.value.handler.signal;
            if (number !== null) {
                release(number);
            }
        }
    }
}
