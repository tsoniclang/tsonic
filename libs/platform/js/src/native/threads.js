export class Lock {
    #held = false;
    identity = Symbol();

    enter() {
        if (this.#held) throw new Error("The lock is already held");
        this.#held = true;
    }

    release() { this.#held = false; }
}

export class WaitSet {
    #identity = null;

    wait(lock) {
        if (this.#identity === null) this.#identity = lock.identity;
        if (this.#identity !== lock.identity) return false;
        // No other thread can notify us. Fail with the caller's grant intact.
        throw new Error("Cannot wait on the only JavaScript thread because no other thread can notify it");
    }

    notifyOne() {}
    notifyAll() {}
}
