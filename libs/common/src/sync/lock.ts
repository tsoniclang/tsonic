import { operators } from "lang:arithmetic";
import { Send, Sync, ThreadBound, MustNotSuspend } from "lang:capabilities";
import { UnsafeCell, enclose, inspect, access } from "lang:cell";
import { drop } from "lang:classes";
import { Unsafe, unsafe } from "lang:unsafe";
import { Lock, WaitSet } from "platform:threads";

// The only access to data is through a guard of this particular lock.
// Transfer of T suffices because sharing the lock cannot share a grant.
class State<T> implements Unsafe<Send, Send<T>>, Unsafe<Sync, Send<T>> {
    readonly lock: Lock;
    readonly data: UnsafeCell<T>;

    constructor(value: owned<T>) {
        this.lock = new Lock();
        this.data = enclose(move(value));
    }
}

export class Mutex<T> implements Unsafe<Send, Send<T>>, Unsafe<Sync, Send<T>> {
    private readonly state: State<T>;

    constructor(value: owned<T>) {
        this.state = new State<T>(move(value));
    }

    lock(): origins<MutexGuard<T>, this> {
        return new MutexGuard<T>(this.state);
    }
}

export class MutexGuard<T> implements ThreadBound, MustNotSuspend {
    private readonly state: borrow<State<T>, state>;

    constructor(state: State<T>) {
        // Failure constructs no guard and cannot release an earlier grant.
        if (!state.lock.enter()) {
            throw new Error("The lock is already held");
        }
        this.state = state;
    }

    [operators.deref](this: MutexGuard<T>): borrow<T, this> {
        return unsafe(() => inspect(this.state.data));
    }

    [operators.derefMut](this: mut<MutexGuard<T>>): mut<T, this> {
        return unsafe(() => access(this.state.data));
    }

    park(this: mut<MutexGuard<T>>, set: WaitSet): void {
        // The mutable guard loan excludes all loans of its projections.
        if (!unsafe(() => set.wait(this.state.lock))) {
            throw new Error("The condition belongs to another mutex");
        }
    }

    @drop unlock(this: mut<MutexGuard<T>>): void {
        unsafe(() => this.state.lock.leave());
    }
}
