import { Word, init, load, store, exchange, fetchAdd, compareExchange } from "lang:atomic";
import { Copy } from "lang:capabilities";
import { acquireFence, releaseFence, acqRelFence, seqCstFence } from "platform:words";

export type AtomicInteger = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64;

class RelaxedOrder implements Copy {
    private constructor() {}
    static readonly value: RelaxedOrder = new RelaxedOrder();
}
export type Relaxed = RelaxedOrder;
export const Relaxed: RelaxedOrder = RelaxedOrder.value;

class AcquireOrder implements Copy {
    private constructor() {}
    static readonly value: AcquireOrder = new AcquireOrder();
}
export type Acquire = AcquireOrder;
export const Acquire: AcquireOrder = AcquireOrder.value;

class ReleaseOrder implements Copy {
    private constructor() {}
    static readonly value: ReleaseOrder = new ReleaseOrder();
}
export type Release = ReleaseOrder;
export const Release: ReleaseOrder = ReleaseOrder.value;

class AcqRelOrder implements Copy {
    private constructor() {}
    static readonly value: AcqRelOrder = new AcqRelOrder();
}
export type AcqRel = AcqRelOrder;
export const AcqRel: AcqRelOrder = AcqRelOrder.value;

class SeqCstOrder implements Copy {
    private constructor() {}
    static readonly value: SeqCstOrder = new SeqCstOrder();
}
export type SeqCst = SeqCstOrder;
export const SeqCst: SeqCstOrder = SeqCstOrder.value;

// The word checks its closed element domain, including native pointers.
// Only fetchAdd further restricts the element, to the integer domain.
export class Atomic<T extends Copy> {
    private readonly word: Word<T>;

    constructor(v: T) {
        this.word = init<T>(v);
    }

    load(): origins<T, this> {
        return load<T, 4>(this.word);
    }

    load(order: Relaxed): origins<T, this> {
        return load<T, 0>(this.word);
    }

    load(order: Acquire): origins<T, this> {
        return load<T, 1>(this.word);
    }

    load(order: SeqCst): origins<T, this> {
        return load<T, 4>(this.word);
    }

    store(v: T): void {
        store<T, 4>(this.word, v);
    }

    store(v: T, order: Relaxed): void {
        store<T, 0>(this.word, v);
    }

    store(v: T, order: Release): void {
        store<T, 2>(this.word, v);
    }

    store(v: T, order: SeqCst): void {
        store<T, 4>(this.word, v);
    }

    exchange(v: T): origins<T, this> {
        return exchange<T, 4>(this.word, v);
    }

    exchange(v: T, order: Relaxed): origins<T, this> {
        return exchange<T, 0>(this.word, v);
    }

    exchange(v: T, order: Acquire): origins<T, this> {
        return exchange<T, 1>(this.word, v);
    }

    exchange(v: T, order: Release): origins<T, this> {
        return exchange<T, 2>(this.word, v);
    }

    exchange(v: T, order: AcqRel): origins<T, this> {
        return exchange<T, 3>(this.word, v);
    }

    exchange(v: T, order: SeqCst): origins<T, this> {
        return exchange<T, 4>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I): I {
        return fetchAdd<I, 4>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I, order: Relaxed): I {
        return fetchAdd<I, 0>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I, order: Acquire): I {
        return fetchAdd<I, 1>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I, order: Release): I {
        return fetchAdd<I, 2>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I, order: AcqRel): I {
        return fetchAdd<I, 3>(this.word, v);
    }

    fetchAdd<I extends AtomicInteger>(this: Atomic<I>, v: I, order: SeqCst): I {
        return fetchAdd<I, 4>(this.word, v);
    }

    compareExchange(expected: T, desired: T): origins<T, this> {
        return compareExchange<T, 4, 4>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Relaxed): origins<T, this> {
        return compareExchange<T, 0, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Relaxed, failure: Relaxed): origins<T, this> {
        return compareExchange<T, 0, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Relaxed, failure: Acquire): origins<T, this> {
        return compareExchange<T, 0, 1>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: Relaxed, failure: SeqCst): origins<T, this> {
        return compareExchange<T, 0, 4>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: Acquire): origins<T, this> {
        return compareExchange<T, 1, 1>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Acquire, failure: Relaxed): origins<T, this> {
        return compareExchange<T, 1, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Acquire, failure: Acquire): origins<T, this> {
        return compareExchange<T, 1, 1>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Acquire, failure: SeqCst): origins<T, this> {
        return compareExchange<T, 1, 4>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: Release): origins<T, this> {
        return compareExchange<T, 2, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Release, failure: Relaxed): origins<T, this> {
        return compareExchange<T, 2, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: Release, failure: Acquire): origins<T, this> {
        return compareExchange<T, 2, 1>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: Release, failure: SeqCst): origins<T, this> {
        return compareExchange<T, 2, 4>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: AcqRel): origins<T, this> {
        return compareExchange<T, 3, 1>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: AcqRel, failure: Relaxed): origins<T, this> {
        return compareExchange<T, 3, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: AcqRel, failure: Acquire): origins<T, this> {
        return compareExchange<T, 3, 1>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: AcqRel, failure: SeqCst): origins<T, this> {
        return compareExchange<T, 3, 4>(this.word, expected, desired);
    }
    compareExchange(expected: T, desired: T, success: SeqCst): origins<T, this> {
        return compareExchange<T, 4, 4>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: SeqCst, failure: Relaxed): origins<T, this> {
        return compareExchange<T, 4, 0>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: SeqCst, failure: Acquire): origins<T, this> {
        return compareExchange<T, 4, 1>(this.word, expected, desired);
    }

    compareExchange(expected: T, desired: T, success: SeqCst, failure: SeqCst): origins<T, this> {
        return compareExchange<T, 4, 4>(this.word, expected, desired);
    }
}

export function fence(order: Acquire): void {
    acquireFence();
}
export function fence(order: Release): void {
    releaseFence();
}
export function fence(order: AcqRel): void {
    acqRelFence();
}
export function fence(order: SeqCst): void {
    seqCstFence();
}
