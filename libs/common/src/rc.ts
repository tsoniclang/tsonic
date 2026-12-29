import { operators } from "lang:arithmetic";
import { Clone, Copy, ThreadBound } from "lang:capabilities";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";
import { Allocation } from "./allocation";
import { Counts } from "./ownership/allocation";
import { LocalCount } from "./ownership/counts";

// Only this module can mint a ticket. Copying the ticket aliases the
// address. The caller must already have acquired the corresponding count.
class Ticket<T> implements Copy {
    readonly address: Allocation<Counts<LocalCount>, T>;

    constructor(value: owned<T>) {
        const counts = new Counts<LocalCount>(new LocalCount(), new LocalCount());
        this.address = unsafe(() => new Allocation<Counts<LocalCount>, T>(move(counts), move(value)));
    }

    state(): borrow<Counts<LocalCount>, this> {
        return unsafe(() => this.address.header());
    }

    releaseWeak(): void {
        if (!this.state().weak.release()) {
            return;
        }
        // Storage is free before the returned header ends in ets.
        const retired = unsafe(() => this.address.release());
    }
}

export class Rc<T> implements Clone, ThreadBound {
    private readonly claim: Ticket<T>;

    constructor(value: owned<T>) {
        this.claim = new Ticket<T>(move(value));
    }

    private constructor(claim: Ticket<T>) {
        this.claim = claim;
    }

    [operators.clone](this: Rc<T>): Rc<T> {
        this.claim.state().strong.retain();
        return new Rc<T>(this.claim);
    }

    [operators.deref](this: Rc<T>): borrow<T, this> {
        return unsafe(() => this.claim.address.value());
    }

    ptrEq(other: Rc<T>): boolean {
        return this.claim.address === other.claim.address;
    }

    downgrade(): Weak<T> {
        this.claim.state().weak.retain();
        return new Weak<T>(this.claim);
    }

    static upgrade<T>(claim: Ticket<T>): Rc<T> | null {
        if (!claim.state().strong.upgrade()) {
            return null;
        }
        return new Rc<T>(claim);
    }

    @drop release(this: mut<Rc<T>>): void {
        const state = this.claim.state();
        if (!state.strong.release()) {
            return;
        }
        // No read loan remains. Keep the implicit weak claim through
        // recursive destruction and relinquish it on either exit.
        try {
            const retired = unsafe(() => this.claim.address.take());
        } finally {
            this.claim.releaseWeak();
        }
    }
}

export class Weak<T> implements Clone, ThreadBound {
    private readonly claim: Ticket<T>;

    constructor(claim: Ticket<T>) {
        this.claim = claim;
    }

    [operators.clone](this: Weak<T>): Weak<T> {
        this.claim.state().weak.retain();
        return new Weak<T>(this.claim);
    }

    upgrade(): Rc<T> | null {
        return Rc.upgrade<T>(this.claim);
    }

    @drop release(this: mut<Weak<T>>): void {
        this.claim.releaseWeak();
    }
}
