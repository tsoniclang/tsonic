import { createHook } from "node:async_hooks";

class Slots {
    entries = new Map();
    last = null;
    closed = false;

    close() {
        if (this.closed) return;
        this.closed = true;
        let failed = false;
        let failure;
        while (this.last !== null) {
            const entry = this.last;
            this.last = entry.previous;
            this.entries.delete(entry.key);
            const retire = entry.retire;
            try {
                try { retire(); }
                finally { retire.release?.(); }
            } catch (error) {
                failed = true;
                failure = error;
            }
        }
        if (failed) throw failure;
    }
}

const processSlots = new Slots();
const threadSlots = new Slots();

export class Executor {
    slots = new Slots();
    #entered = false;
    bell = new Bell();

    enter(body) {
        try {
            if (this.slots.closed) throw new Error("The executor is closed");
            if (this.#entered) throw new Error("The executor has already been entered");
            this.#entered = true;
            body(this);
        } finally {
            body.release?.();
        }
    }

    close() { if (!this.bell.notify) this.slots.close(); }
    release() { this.close(); }
}

class Claim {
    #slots;
    #entry;
    #pending;

    constructor(slots, key) {
        if (slots.closed) throw new Error("The slot scope is closed");
        this.#slots = slots;
        const entry = slots.entries.get(key);
        this.#pending = entry === undefined;
        if (this.#pending) {
            this.#entry = { key, id: null, retire: null, previous: null };
            slots.entries.set(key, this.#entry);
        } else {
            if (entry.id === null) throw new Error("Recursive initialization of slot " + key);
            this.#entry = entry;
        }
    }

    current() { return this.#entry.id; }

    // Only the owner of an unpublished claim can roll it back.
    release() {
        if (!this.#pending) return;
        this.#pending = false;
        this.#slots.entries.delete(this.#entry.key);
    }

    commit(id, retire) {
        if (!this.#pending || this.#slots.closed) throw new Error("The reservation is no longer vacant");
        this.#pending = false;
        const entry = this.#entry;
        entry.id = id;
        if (retire === null) return;
        // A nested factory may have published while this key was reserved.
        entry.retire = retire;
        entry.previous = this.#slots.last;
        this.#slots.last = entry;
    }
}

export class Reservation extends Claim {
    publish(id, retire) { this.commit(id, retire); }
}

export class ProcessReservation extends Claim {
    publish(id) { this.commit(id, null); }
}

export function reserveProcess(scope, key) {
    return new ProcessReservation(processSlots, key);
}

export function reserveThread(scope, key) {
    return new Reservation(threadSlots, key);
}

export function reserveExecutor(scope, key, executor) {
    return new Reservation(executor.slots, key);
}

export function endthread() { threadSlots.close(); }

export class Bell {}
export function arm(executor) { return executor.bell; }
export function ring(bell) { bell.notify?.(); }
export function changed(executor) { ring(executor.bell); }
export function timeNow() { return process.hrtime.bigint(); }

export function watch(turn, executor) {
    const bell = executor.bell;
    let queued = false;
    function ready(idle) {
        if (!bell.notify) return;
        process.off("beforeExit", bell.idle);
        clearTimeout(bell.timer);
        bell.unpark?.();
        let pending = false;
        try { pending = turn(idle, executor); }
        finally {
            if (!pending) {
                bell.notify = bell.idle = undefined;
                bell.channel?.port1.close();
                bell.channel?.port2.close();
                try { turn.release?.(executor); }
                finally { executor.close(); }
            }
        }
    }
    bell.idle = () => ready(true);
    bell.notify = () => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
            queued = false;
            ready(false);
        });
    };
    ring(bell);
}

export function sleep(delay, referenced, idle, executor) {
    const bell = executor.bell;
    if (delay >= 0) {
        bell.timer = setTimeout(bell.notify, delay);
        if (referenced) return;
        bell.timer.unref();
    }
    process.once("beforeExit", bell.idle);
    if (!idle) return;
    if (!bell.channel) {
        bell.channel = new MessageChannel();
        bell.channel.port1.start();
        bell.unpark = () => {
            bell.turn.disable();
            bell.channel.port1.unref();
        };
        bell.turn = createHook({before: bell.unpark});
    }
    bell.channel.port1.ref();
    bell.turn.enable();
}
