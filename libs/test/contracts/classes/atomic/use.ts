import { Atomic, Acquire, Release, Relaxed, AcqRel, SeqCst, fence } from "common:atomic";

export function main(): void {
    const word = new Atomic<uint32>(0);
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
