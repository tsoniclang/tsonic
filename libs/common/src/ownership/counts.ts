import { Word, init, load, compareExchange, fetchAdd } from "lang:atomic";
import { UnsafeCell, inspect, access, enclose } from "lang:cell";
import { ThreadBound } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { replace } from "../ownership";

function successor(n: uint32): uint32 {
    if (n === 4294967295) {
        throw new Error("Too many references");
    }
    return n + 1;
}

// A local count cannot cross a thread. Neither a read nor an exchange
// runs user code. Check for overflow before opening the write access.
export class LocalCount implements ThreadBound {
    private readonly count: UnsafeCell<uint32>;

    constructor() {
        this.count = enclose<uint32>(1);
    }

    retain(): void {
        const n: uint32 = unsafe(() => inspect(this.count));
        const next = successor(n);
        replace(
            unsafe(() => access(this.count)),
            next,
        );
    }

    upgrade(): boolean {
        const n: uint32 = unsafe(() => inspect(this.count));
        if (n === 0) {
            return false;
        }
        const next = successor(n);
        replace(
            unsafe(() => access(this.count)),
            next,
        );
        return true;
    }

    release(): boolean {
        const n: uint32 = unsafe(() => inspect(this.count));
        replace(
            unsafe(() => access(this.count)),
            n - 1,
        );
        return n === 1;
    }
}

export class AtomicCount {
    private readonly count: Word<uint32>;

    constructor() {
        this.count = init<uint32>(1);
    }

    // The caller holds a live claim. A rejected increment is paid back
    // before any callback or failure. See the concurrency bound in the LLD.
    retain(): void {
        if (fetchAdd<uint32, 0>(this.count, 1) < 2147483648) {
            return;
        }
        fetchAdd<uint32, 0>(this.count, 4294967295);
        throw new Error("Too many references");
    }

    // Zero is absorbing. An upgrade competes with the final release
    // on the same word, before any access to the data.
    upgrade(): boolean {
        let n = load<uint32, 0>(this.count);
        while (n !== 0) {
            if (n >= 2147483648) {
                throw new Error("Too many references");
            }
            const seen = compareExchange<uint32, 0, 0>(this.count, n, n + 1);
            if (seen === n) {
                return true;
            }
            n = seen;
        }
        return false;
    }

    release(): boolean {
        // Exactly one claim pays for this wrapping subtraction.
        if (fetchAdd<uint32, 2>(this.count, 4294967295) !== 1) {
            return false;
        }
        // This acquire observes the terminal zero and the release sequence.
        return load<uint32, 1>(this.count) === 0;
    }
}
