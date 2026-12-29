export class Lock {
    #held = false;

    enter() {
        if (this.#held) return false;
        this.#held = true;
        return true;
    }

    leave() { this.#held = false; }
}

export class WaitSet {
    #lock = null;

    wait(lock) {
        if (this.#lock === null) this.#lock = lock;
        if (this.#lock !== lock) return false;
        // No other thread can notify us. Fail with the caller's grant intact.
        throw new Error("Cannot wait on the only JavaScript thread because no other thread can notify it");
    }

    notifyOne() {}
    notifyAll() {}
}
