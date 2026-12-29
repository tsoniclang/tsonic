export class Lock {
    #held = null;

    enter() {
        if (this.#held !== null) throw new Error("The lock is already held");
        return this.#held = new Grant(this);
    }

    release(grant) {
        if (this.#held === grant) this.#held = null;
    }
}

export class Grant {
    constructor(lock) { this.lock = lock; }
    leave() { this.lock.release(this); }
}

export class WaitSet {
    #lock = null;

    wait(base, key) {
        const lock = base[key].lock;
        if (this.#lock === null) this.#lock = lock;
        if (this.#lock !== lock) return false;
        // No other thread can notify us. Fail with the caller's grant intact.
        throw new Error("Cannot wait on the only JavaScript thread because no other thread can notify it");
    }

    notifyOne() {}
    notifyAll() {}
}
