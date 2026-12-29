import { Rc } from "../rc";
import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Mutex } from "../mutex";
import { Atomic } from "../atomic";

// Only the loop calls the handler. It may cancel or refresh itself.
export class Registration implements Clone {
    private readonly active: Rc<Atomic<boolean>>;
    private readonly cancelled: Rc<Atomic<boolean>>;

    private constructor(active: owned<Rc<Atomic<boolean>>>, cancelled: owned<Rc<Atomic<boolean>>>) {
        this.active = move(active);
        this.cancelled = move(cancelled);
    }

    [operators.clone](this: Registration): Registration {
        return new Registration(this.active.clone(), this.cancelled.clone());
    }

    constructor() {
        this.active = new Rc<Atomic<boolean>>(new Atomic<boolean>(true));
        this.cancelled = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    }

    closed(): boolean {
        return !this.active.value.load();
    }
    wasCancelled(): boolean {
        return this.cancelled.value.load();
    }

    cancel(): boolean {
        if (this.closed()) {
            return false;
        }
        this.active.value.store(false);
        this.cancelled.value.store(true);
        return true;
    }

    retire(): void {
        this.active.value.store(false);
    }

    invoke(repeat: boolean, callback: () => void): void {
        if (this.closed()) {
            return;
        }
        if (!repeat) {
            this.active.value.store(false);
        }
        try {
            callback();
        } catch (error) {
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

export class Ticks implements Clone {
    private readonly state: Rc<Mutex<Pending>>;

    private constructor(state: owned<Rc<Mutex<Pending>>>) {
        this.state = move(state);
    }

    [operators.clone](this: Ticks): Ticks {
        return new Ticks(this.state.clone());
    }

    constructor() {
        this.state = new Rc<Mutex<Pending>>(new Mutex<Pending>(new Pending()));
    }

    push(): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            return false;
        }
        if (guard.value.count === 0xffffffffffffffff) {
            throw new Error("Too many pending ticks");
        }
        guard.value.count += 1;
        return guard.value.count === 1;
    }

    take(): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            throw new Error("Interval is closed");
        }
        if (guard.value.count === 0) {
            return false;
        }
        guard.value.count -= 1;
        return true;
    }

    close(): boolean {
        let guard = this.state.value.lock();
        if (guard.value.closed) {
            return false;
        }
        guard.value.closed = true;
        guard.value.count = 0;
        return true;
    }
}
