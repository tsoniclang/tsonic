export class Lock {
    #grant = new Grant(this);

    enter() {
        if (this.#grant.held) throw new Error("The lock is already held");
        this.#grant.held = true;
        return this.#grant;
    }
}

// Only the provider can reach this object. The source owner calls
// release at its end and cannot survive the next acquisition.
export class Grant {
    held = false;
    constructor(lock) { this.lock = lock; }
    release() { this.held = false; }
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
