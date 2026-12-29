import { UnsafeCell, enclose, inspect, access } from "lang:cell";
import { unsafe } from "lang:unsafe";
import { replace } from "lang:storage";
import { ThreadBound } from "lang:capabilities";

class Claims implements ThreadBound {
    private readonly n: UnsafeCell<uint32>;
    constructor() {
        this.n = enclose<uint32>(1);
    }
    retain(): boolean {
        const n: uint32 = unsafe(() => inspect(this.n));
        if (n === 0) {
            return false;
        }
        if (n === 4294967295) {
            throw new Error("Count");
        }
        replace(
            unsafe(() => access(this.n)),
            n + 1,
        );
        return true;
    }
    release(): boolean {
        const n: uint32 = unsafe(() => inspect(this.n));
        replace(
            unsafe(() => access(this.n)),
            n - 1,
        );
        return n === 1;
    }
}

// The stack owner supplies stable storage for both local tickets.
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { operators } from "lang:arithmetic";

class Ticket implements Clone {
    private readonly claims: borrow<Claims, claims>;
    constructor(claims: Claims) {
        if (!claims.retain()) {
            throw new Error("Closed");
        }
        this.claims = claims;
    }
    [operators.clone](this: Ticket): origins<Ticket, claims> {
        return new Ticket(this.claims);
    }
    @drop close(this: mut<Ticket>): void {
        this.claims.release();
    }
}
export function main(): void {
    const root = new Claims();
    {
        const first = new Ticket(root);
        const second = first.clone();
        if (root.release()) {
            throw new Error("Early end");
        }
    }
    if (root.retain()) {
        throw new Error("Reopened");
    }
}
