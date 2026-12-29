import { Atomic, Acquire, Release, Relaxed, AcqRel, SeqCst, fence } from "common:atomic";

// The two orders are independent. A failed comparison is a load.
function independentOrders(word: Atomic<uint32>): void {
    word.compareExchange(0, 0);
    word.compareExchange(0, 0, Relaxed);
    word.compareExchange(0, 0, Acquire);
    word.compareExchange(0, 0, Release);
    word.compareExchange(0, 0, AcqRel);
    word.compareExchange(0, 0, SeqCst);
    word.compareExchange(0, 0, Relaxed, Relaxed);
    word.compareExchange(0, 0, Relaxed, Acquire);
    word.compareExchange(0, 0, Relaxed, SeqCst);
    word.compareExchange(0, 0, Acquire, Relaxed);
    word.compareExchange(0, 0, Acquire, Acquire);
    word.compareExchange(0, 0, Acquire, SeqCst);
    word.compareExchange(0, 0, Release, Relaxed);
    word.compareExchange(0, 0, Release, Acquire);
    word.compareExchange(0, 0, Release, SeqCst);
    word.compareExchange(0, 0, AcqRel, Relaxed);
    word.compareExchange(0, 0, AcqRel, Acquire);
    word.compareExchange(0, 0, AcqRel, SeqCst);
    word.compareExchange(0, 0, SeqCst, Relaxed);
    word.compareExchange(0, 0, SeqCst, Acquire);
    word.compareExchange(0, 0, SeqCst, SeqCst);
}

export function main(): void {
    const word = new Atomic<uint32>(0);
    independentOrders(word);
    word.store(7, Release);
    const order = Acquire;
    if (word.load(order) !== 7 || word.fetchAdd(1, Relaxed) !== 7) {
        throw new Error("Load");
    }
    if (word.compareExchange(8, 12, AcqRel, Acquire) !== 8) {
        throw new Error("Success");
    }
    if (word.compareExchange(7, 1, Release) !== 12 || word.exchange(3, SeqCst) !== 12) {
        throw new Error("Failure");
    }
    fence(Acquire);
    fence(Release);
    fence(AcqRel);
    fence(SeqCst);
    if (word.load() !== 3) {
        throw new Error("Exchange");
    }
}
