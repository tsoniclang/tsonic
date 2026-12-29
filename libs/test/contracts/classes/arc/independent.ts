import { Word, init, compareExchange, load, fetchAdd } from "lang:atomic";

class Claims {
    private readonly n: Word<uint32>;
    constructor() {
        this.n = init<uint32>(1);
    }
    retain(): boolean {
        let n = load<uint32, 0>(this.n);
        while (n !== 0) {
            if (n === 4294967295) {
                throw new Error("Count");
            }
            const old = compareExchange<uint32, 0, 0>(this.n, n, n + 1);
            if (old === n) {
                return true;
            }
            n = old;
        }
        return false;
    }
    release(): boolean {
        return fetchAdd<uint32, 3>(this.n, 4294967295) === 1;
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
