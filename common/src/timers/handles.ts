import { Copyable } from "lang:capabilities";
import { Mutex, Atomic } from "lang:threads";

// Only the loop calls the handler. It may cancel or refresh itself.
export class Registration implements Copyable {
    private readonly active: Shared<Atomic<boolean>>;
    private readonly cancelled: Shared<Atomic<boolean>>;

    constructor() {
        this.active = new Shared<Atomic<boolean>>(new Atomic<boolean>(true));
        this.cancelled = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    }

    closed(): boolean { return !this.active.value.load(); }
    wasCancelled(): boolean { return this.cancelled.value.load(); }

    cancel(): boolean {
        if (this.closed()) return false;
        this.active.value.store(false);
        this.cancelled.value.store(true);
        return true;
    }

    retire(): void { this.active.value.store(false); }

    invoke(repeat: boolean, callback: () => void): void {
        if (this.closed()) return;
        if (!repeat) this.active.value.store(false);
        try { callback(); }
        catch (error) {
            this.active.value.store(false);
            throw move(error);
        }
    }
}

class Pending {
    count: uint64;
    closed: boolean;

    constructor() {
        this.count = 0;
        this.closed = false;
    }
}

export class Ticks implements Copyable {
    private readonly state: Shared<Mutex<Pending>>;

    constructor() {
        this.state = new Shared<Mutex<Pending>>(new Mutex<Pending>(new Pending()));
    }

    push(): boolean {
        using guard = this.state.value.lock();
        if (guard.value.closed) return false;
        if (guard.value.count === 0xffffffffffffffff) throw new Error("Too many pending ticks");
        guard.value.count += 1;
        return guard.value.count === 1;
    }

    take(): boolean {
        using guard = this.state.value.lock();
        if (guard.value.closed) throw new Error("Interval is closed");
        if (guard.value.count === 0) return false;
        guard.value.count -= 1;
        return true;
    }

    close(): boolean {
        using guard = this.state.value.lock();
        if (guard.value.closed) return false;
        guard.value.closed = true;
        guard.value.count = 0;
        return true;
    }
}
