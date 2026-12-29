import { Atomic, Acquire, Release, Relaxed, AcqRel, SeqCst, fence } from "common:atomic";

// Refuse the indicated use. A failed comparison is a load and cannot use Release.
export function main(): void {
    const x = new Atomic<uint32>(0);
    x.compareExchange(0, 1, Release, Release);
}
